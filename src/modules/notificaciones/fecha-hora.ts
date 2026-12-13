/** Render de fecha/hora en la zona horaria del tenant (`public.tenants.zona_horaria`). */

export function fechaHoraEnZona(
  instante: string | Date,
  zonaHoraria: string,
): { fecha: string; hora: string; dia: string } {
  const d = instante instanceof Date ? instante : new Date(instante);
  const fecha = new Intl.DateTimeFormat('es-AR', {
    timeZone: zonaHoraria,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  const hora = new Intl.DateTimeFormat('es-AR', {
    timeZone: zonaHoraria,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  // Día ISO (yyyy-mm-dd) en la zona del tenant: clave de agrupación del flujo guiado.
  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return { fecha, hora, dia };
}
