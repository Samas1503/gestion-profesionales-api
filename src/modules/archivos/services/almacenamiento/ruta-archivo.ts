import { ErrorDeDominio } from '../../../../common/errors/error-de-dominio';

export function validarRutaRelativaArchivo(rutaRelativa: string): void {
  const segmentos = rutaRelativa.split('/');
  const invalida =
    !rutaRelativa ||
    rutaRelativa.length > 500 ||
    rutaRelativa.includes('\0') ||
    rutaRelativa.startsWith('/') ||
    /^[a-zA-Z]:/.test(rutaRelativa) ||
    rutaRelativa.includes('\\') ||
    segmentos.some((segmento) => !segmento || segmento === '.' || segmento === '..');
  if (invalida) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Ruta de archivo inválida');
  }
}
