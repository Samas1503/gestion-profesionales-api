/**
 * TLS pineado para el pooler de Supabase (Supavisor).
 *
 * El pooler presenta un certificado encadenado a la CA propia "Supabase Root
 * 2021 CA", que no forma parte del bundle de CAs del sistema: sslmode=require
 * alcanza para cifrar pero no valida nada en node-pg (donde require actúa como
 * verify-full contra las CAs del sistema) y la conexión queda expuesta si no se
 * distribuye la CA. El certificado de abajo es público — lo publica Supabase en
 * su documentación y en el dashboard de cada proyecto — y se embebe para que el
 * deploy serverless no dependa de rutas de archivos.
 *
 * El pooler no ofrece SCRAM-SHA-256-PLUS, así que channel_binding=require no es
 * usable ahí: la validación fuerte queda cubierta por verify-full con esta CA
 * pineada y verificación de hostname estándar de TLS.
 */

export const CA_POOLER_SUPABASE = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----
`;

/**
 * Hosts del pooler de Supabase: aws-<n>-<region>.pooler.supabase.com, con
 * coincidencia exacta y anclada — un sufijo o subdominio adicional no califica.
 */
export const REGEX_HOST_POOLER_SUPABASE = /^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/;

export function esHostPoolerSupabase(hostname: string): boolean {
  return REGEX_HOST_POOLER_SUPABASE.test(hostname);
}

export interface ConexionTlsPooler {
  connectionString: string;
  ssl: { ca: string; rejectUnauthorized: true };
}

/**
 * Si la URL apunta al pooler de Supabase, devuelve la cadena sin parámetros de
 * query y el objeto ssl con la CA pineada para aplicar aparte. Es necesario
 * quitar los parámetros porque en node-pg los valores parseados de
 * connectionString pisan el objeto ssl pasado al Pool: cualquier sslmode en la
 * cadena genera un ssl vacío que reemplazaría la CA pineada. La verificación de
 * hostname la hace TLS estándar de Node (nunca se deshabilita
 * checkServerIdentity). Devuelve null para cualquier otro host — el camino de
 * Neon no se toca.
 */
export function resolverTlsPoolerSupabase(connectionString: string): ConexionTlsPooler | null {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return null;
  }
  if (!esHostPoolerSupabase(url.hostname)) return null;
  url.search = '';
  return {
    connectionString: url.toString(),
    ssl: { ca: CA_POOLER_SUPABASE, rejectUnauthorized: true },
  };
}
