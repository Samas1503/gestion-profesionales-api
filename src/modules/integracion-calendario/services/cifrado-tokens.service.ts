import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { ConfiguracionService } from '../../../config/configuracion.service';

/**
 * Cifrado envelope de secretos OAuth (anexo §8):
 *
 * 1. Por secreto se genera una DEK aleatoria de 256 bits (una por conexión y
 *    una por inicio OAuth efímero, porque el inicio todavía no tiene
 *    conexion_id).
 * 2. El secreto se cifra con AES-256-GCM y nonce aleatorio de 96 bits.
 * 3. La DEK se envuelve con la KEK (config `googleTokenEncryptionKey`; en
 *    producción la resuelve el KMS/secret manager de PA-2.10) también con
 *    AES-256-GCM y su propio nonce.
 * 4. En base se guarda `nonce|tag|ciphertext` como bytea y
 *    `clave_datos_envuelta = nonce|tag|dek_cifrada`, junto a `version_clave`.
 * 5. El AAD incluye tenant, usuario, sujeto (conexión o inicio), proveedor y
 *    tipo de secreto: un ciphertext copiado a otra fila/tipo/tenant no descifra.
 *
 * Un fallo de autenticación AEAD/AAD o una versión de clave desconocida es un
 * incidente de seguridad/configuración (§9.3.12): nunca se relaja la
 * verificación ni se deriva material de datos personales (§8.5).
 */

export const VERSION_KEK_ACTUAL = 1;

export type SujetoSecreto =
  { sujetoTipo: 'conexion'; sujetoId: string } | { sujetoTipo: 'inicio'; sujetoId: string };

export type AadSecreto = {
  tenantId: string;
  userId: string;
  proveedor: 'google';
  tipo: 'refresh_token' | 'pkce_verifier';
} & SujetoSecreto;

export interface SecretoCifrado {
  /** Formato binario: nonce (12) | tag (16) | ciphertext. */
  ciphertext: Buffer;
  /** Formato binario: nonce (12) | tag (16) | dek cifrada. */
  claveDatosEnvuelta: Buffer;
  versionClave: number;
}

/** Fallo de descifrado/versión: el caller marca `requiere_reconexion`. */
export class ErrorCifradoTokens extends Error {
  constructor(
    public readonly codigo: 'AEAD' | 'VERSION_CLAVE_DESCONOCIDA',
    detalle: string,
  ) {
    super(detalle);
    this.name = 'ErrorCifradoTokens';
  }
}

const LARGO_NONCE = 12;
const LARGO_TAG = 16;
const LARGO_DEK = 32;

function aadCanonico(aad: AadSecreto): Buffer {
  return Buffer.from(
    `v1|tenant=${aad.tenantId}|user=${aad.userId}` +
      `|sujeto=${aad.sujetoTipo}:${aad.sujetoId}|proveedor=${aad.proveedor}|tipo=${aad.tipo}`,
    'utf8',
  );
}

function cifrarGcm(clave: Buffer, aad: Buffer, claro: Buffer): Buffer {
  const nonce = randomBytes(LARGO_NONCE);
  const cipher = createCipheriv('aes-256-gcm', clave, nonce);
  cipher.setAAD(aad);
  const ct = Buffer.concat([cipher.update(claro), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ct]);
}

function descifrarGcm(clave: Buffer, aad: Buffer, blob: Buffer): Buffer {
  if (blob.length <= LARGO_NONCE + LARGO_TAG) {
    throw new ErrorCifradoTokens('AEAD', 'Ciphertext con longitud inválida');
  }
  const nonce = blob.subarray(0, LARGO_NONCE);
  const tag = blob.subarray(LARGO_NONCE, LARGO_NONCE + LARGO_TAG);
  const ct = blob.subarray(LARGO_NONCE + LARGO_TAG);
  const decipher = createDecipheriv('aes-256-gcm', clave, nonce);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new ErrorCifradoTokens('AEAD', 'Falló la verificación de autenticación del secreto');
  }
}

@Injectable()
export class CifradoTokensService {
  constructor(private readonly configuracion: ConfiguracionService) {}

  /**
   * KEK derivada del material de entorno con SHA-256: nunca de DNI, matrícula,
   * email ni datos personales (§8.5). En producción la envoltura real la hace
   * el KMS/secret manager (PA-2.10); esta implementación cubre desarrollo y
   * tests con la clave maestra local de 32+ caracteres.
   */
  private kek(versionClave: number): Buffer {
    if (versionClave !== VERSION_KEK_ACTUAL) {
      throw new ErrorCifradoTokens(
        'VERSION_CLAVE_DESCONOCIDA',
        `No hay KEK configurada para version_clave=${versionClave}`,
      );
    }
    return createHash('sha256')
      .update(this.configuracion.obtener().googleTokenEncryptionKey, 'utf8')
      .digest();
  }

  /** Cifra un secreto (refresh token o verifier PKCE) con una DEK nueva. */
  cifrar(secreto: string, aad: AadSecreto): SecretoCifrado {
    const versionClave = VERSION_KEK_ACTUAL;
    const aadBuf = aadCanonico(aad);
    const dek = randomBytes(LARGO_DEK);
    try {
      const ciphertext = cifrarGcm(dek, aadBuf, Buffer.from(secreto, 'utf8'));
      // La envoltura queda ligada al mismo sujeto: una DEK envuelta copiada a
      // otra fila/tenant/tipo no desenvuelve como válida.
      const claveDatosEnvuelta = cifrarGcm(this.kek(versionClave), aadBuf, dek);
      return { ciphertext, claveDatosEnvuelta, versionClave };
    } finally {
      dek.fill(0);
    }
  }

  /**
   * Descifra un secreto. AEAD inválido o `version_clave` sin KEK disponible
   * lanzan ErrorCifradoTokens: el caller decide `requiere_reconexion`,
   * jamás un bypass.
   */
  descifrar(e: {
    ciphertext: Buffer;
    claveDatosEnvuelta: Buffer;
    versionClave: number;
    aad: AadSecreto;
  }): string {
    const aadBuf = aadCanonico(e.aad);
    const dek = descifrarGcm(this.kek(e.versionClave), aadBuf, e.claveDatosEnvuelta);
    try {
      return descifrarGcm(dek, aadBuf, e.ciphertext).toString('utf8');
    } finally {
      dek.fill(0);
    }
  }
}
