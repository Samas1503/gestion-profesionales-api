import { Configuracion } from '../../../src/config/configuracion';
import { ConfiguracionService } from '../../../src/config/configuracion.service';
import {
  AadSecreto,
  CifradoTokensService,
  ErrorCifradoTokens,
} from '../../../src/modules/integracion-calendario/services/cifrado-tokens.service';

/**
 * Unit §14: cifrado envelope AES-256-GCM — roundtrip, AAD estricto por
 * tenant/usuario/sujeto/proveedor/tipo, versión de clave y DEK por secreto.
 */

const KEK = 'k'.repeat(40);

function servicio(): CifradoTokensService {
  const configuracion = {
    obtener: () => ({ googleTokenEncryptionKey: KEK }) as Configuracion,
  } as ConfiguracionService;
  return new CifradoTokensService(configuracion);
}

const AAD: AadSecreto = {
  tenantId: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  proveedor: 'google',
  tipo: 'refresh_token',
  sujetoTipo: 'conexion',
  sujetoId: '33333333-3333-4333-8333-333333333333',
};

describe('CifradoTokensService (envelope AES-256-GCM)', () => {
  it('cifra y descifra el secreto con el mismo AAD', () => {
    const s = servicio();
    const cifrado = s.cifrar('refresh-token-de-prueba', AAD);
    expect(s.descifrar({ ...cifrado, aad: AAD })).toBe('refresh-token-de-prueba');
  });

  it('genera una DEK envuelta distinta por secreto (DEK por conexión/inicio)', () => {
    const s = servicio();
    const a = s.cifrar('token', AAD);
    const b = s.cifrar('token', AAD);
    // Mismo claro y mismo AAD: ciphertext y envoltura difieren por DEK/nonce.
    expect(a.ciphertext.equals(b.ciphertext)).toBe(false);
    expect(a.claveDatosEnvuelta.equals(b.claveDatosEnvuelta)).toBe(false);
    expect(a.versionClave).toBe(1);
  });

  it.each<[string, (aad: AadSecreto) => AadSecreto]>([
    ['tenant', (aad) => ({ ...aad, tenantId: '99999999-9999-4999-8999-999999999999' })],
    ['usuario', (aad) => ({ ...aad, userId: '99999999-9999-4999-8999-999999999999' })],
    [
      'sujeto (conexión/inicio)',
      (aad) => ({ ...aad, sujetoId: '99999999-9999-4999-8999-999999999999' }),
    ],
    ['tipo de secreto', (aad) => ({ ...aad, tipo: 'pkce_verifier' })],
    ['tipo de sujeto', (aad) => ({ ...aad, sujetoTipo: 'inicio' })],
  ])('falla al cambiar el %s del AAD', (_nombre, mutar) => {
    const s = servicio();
    const cifrado = s.cifrar('token', AAD);
    expect(() => s.descifrar({ ...cifrado, aad: mutar(AAD) })).toThrow(ErrorCifradoTokens);
    try {
      s.descifrar({ ...cifrado, aad: mutar(AAD) });
    } catch (e) {
      expect((e as ErrorCifradoTokens).codigo).toBe('AEAD');
    }
  });

  it('una DEK envuelta copiada de otro sujeto no desenvuelve (AAD en la envoltura)', () => {
    const s = servicio();
    const otroAad: AadSecreto = {
      ...AAD,
      sujetoId: '44444444-4444-4444-8444-444444444444',
    };
    const a = s.cifrar('token', AAD);
    const b = s.cifrar('token', otroAad);
    // Mezclar la envoltura de b con el ciphertext de a bajo el AAD de a.
    expect(() =>
      s.descifrar({
        ciphertext: a.ciphertext,
        claveDatosEnvuelta: b.claveDatosEnvuelta,
        versionClave: a.versionClave,
        aad: AAD,
      }),
    ).toThrow(ErrorCifradoTokens);
  });

  it('rechaza version_clave sin KEK disponible', () => {
    const s = servicio();
    const cifrado = s.cifrar('token', AAD);
    try {
      s.descifrar({ ...cifrado, versionClave: 99, aad: AAD });
      fail('debió lanzar');
    } catch (e) {
      expect(e).toBeInstanceOf(ErrorCifradoTokens);
      expect((e as ErrorCifradoTokens).codigo).toBe('VERSION_CLAVE_DESCONOCIDA');
    }
  });

  it('un ciphertext manipulado no pasa la verificación de autenticación', () => {
    const s = servicio();
    const cifrado = s.cifrar('token', AAD);
    const corrupto = Buffer.from(cifrado.ciphertext);
    corrupto[corrupto.length - 1] ^= 0xff;
    expect(() => s.descifrar({ ...cifrado, ciphertext: corrupto, aad: AAD })).toThrow(
      ErrorCifradoTokens,
    );
  });
});
