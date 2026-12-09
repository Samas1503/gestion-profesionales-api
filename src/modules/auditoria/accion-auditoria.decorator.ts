import { SetMetadata } from '@nestjs/common';

export const CLAVE_ACCION_AUDITORIA = 'accionAuditoria';
export const CLAVE_SIN_AUDITORIA = 'sinAuditoria';

/**
 * Acción explícita de la fila de solicitud, por ejemplo
 * `@AccionAuditoria('credencial.emitir')`. Sin el decorador, la acción se
 * deriva de la plantilla de la ruta y el método.
 */
export const AccionAuditoria = (accion: string) => SetMetadata(CLAVE_ACCION_AUDITORIA, accion);

/**
 * Única vía de opt-out de la fila de solicitud (además de la lista cerrada
 * /health*, /docs*, /reference* y OPTIONS). El motivo es obligatorio.
 */
export const SinAuditoria = (motivo: string) => SetMetadata(CLAVE_SIN_AUDITORIA, motivo);
