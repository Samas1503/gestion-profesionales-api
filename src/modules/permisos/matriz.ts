/**
 * Matriz de permisos como datos: fuente única de verdad (WI-U).
 * Cada celda se deriva de docs/roles-y-permisos.md y de las specs de etapa (§3 Roles y §7 Endpoints).
 * Lo que esos documentos no resuelven queda 'a_definir' y deniega.
 *
 * 2026-12-09: se elimina el rol comision por decisión del responsable.
 */

export const ACTORES = [
  'presidencia',
  'secretaria',
  'tesoreria',
  'administrador_institucion',
  'profesional',
  'paciente',
  'administrador_plataforma',
  'publico',
] as const;

export type Actor = (typeof ACTORES)[number];

export type Alcance = 'si' | 'propio' | 'no' | 'a_definir';

export type FilaMatriz = {
  permiso: `${string}.${string}`;
  etapa: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  descripcion: string;
  alcances: Record<Actor, Alcance>;
};

function fila(
  permiso: FilaMatriz['permiso'],
  etapa: FilaMatriz['etapa'],
  descripcion: string,
  alcances: Partial<Record<Actor, Alcance>>,
): FilaMatriz {
  return {
    permiso,
    etapa,
    descripcion,
    alcances: {
      presidencia: 'no',
      secretaria: 'no',
      tesoreria: 'no',
      administrador_institucion: 'no',
      profesional: 'no',
      paciente: 'no',
      administrador_plataforma: 'no',
      publico: 'no',
      ...alcances,
    },
  };
}

export const MATRIZ: FilaMatriz[] = [
  // ── Etapa 0: fundación ────────────────────────────────────────────────
  fila(
    'sesion.leer',
    0,
    'Consultar la propia sesión (GET /v1/auth/me), con cualquier membresía validada',
    {
      presidencia: 'si',
      secretaria: 'si',
      tesoreria: 'si',
      administrador_institucion: 'si',
      profesional: 'si',
      paciente: 'si',
    },
  ),
  fila('tenant.leer', 0, 'Leer los datos del tenant actual (GET /v1/tenants/actual)', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    administrador_institucion: 'si',
    profesional: 'si',
    paciente: 'si',
  }),
  fila('usuario.leer', 0, 'Listar los usuarios del tenant y su estado de validación', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'si',
  }),
  fila('usuario.validar', 0, 'Validar o rechazar el registro de un usuario del tenant', {
    secretaria: 'si',
    administrador_institucion: 'si',
  }),
  fila('usuario.asignar_rol', 0, 'Asignar o quitar roles de tenant a un usuario validado', {
    presidencia: 'si',
    administrador_institucion: 'si',
  }),
  fila(
    'personal.designar',
    0,
    'Designar personal administrativo (secretaria o tesoreria) de la institución',
    {
      administrador_institucion: 'si',
    },
  ),
  fila('eliminados.ver', 0, 'Listar filas eliminadas lógicamente cuando el recurso lo permite', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'si',
  }),
  fila('auditoria.leer', 0, 'Consultar la auditoría del tenant', {
    presidencia: 'si',
    administrador_institucion: 'si',
  }),
  fila(
    'estadistica.leer',
    0,
    'Ver el tablero de estadísticas del tenant (GET /v1/estadisticas); cada bloque además exige su permiso de base',
    {
      presidencia: 'si',
      secretaria: 'si',
      tesoreria: 'si',
      administrador_institucion: 'si',
    },
  ),
  fila('archivo.leer', 0, 'Ver metadata y contenido de archivos subidos del tenant', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    administrador_institucion: 'si',
    profesional: 'propio',
  }),
  fila(
    'archivo.crear',
    0,
    'Subir imágenes y documentos del tenant al almacenamiento institucional',
    {
      presidencia: 'si',
      secretaria: 'si',
      administrador_institucion: 'si',
      profesional: 'propio',
    },
  ),

  // ── Etapa 1: legajos y credencial ─────────────────────────────────────
  fila('profesional.leer', 1, 'Ver legajos del colegio', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    profesional: 'propio',
  }),
  fila('profesional.crear', 1, 'Crear un legajo', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('profesional.actualizar', 1, 'Editar un legajo', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila(
    'profesional.eliminar',
    1,
    'Eliminar un legajo (RN-1.3: no se borra; pasa a no_habilitado)',
    {},
  ),
  fila('profesional.restaurar', 1, 'Restaurar un legajo eliminado', {}),
  fila('datos_personales.leer', 1, 'Ver DNI y datos personales del legajo', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
    profesional: 'propio',
  }),
  fila(
    'datos_personales.actualizar_propio',
    1,
    'Actualizar fecha de nacimiento, email, teléfono y domicilio del propio legajo',
    {
      profesional: 'propio',
    },
  ),
  fila('formacion.leer', 1, 'Ver la formación del legajo', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    profesional: 'propio',
  }),
  fila('formacion.crear', 1, 'Agregar formación a un legajo', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('formacion.actualizar', 1, 'Editar formación de un legajo', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('formacion.eliminar', 1, 'Eliminar (borrado lógico) formación de un legajo', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('formacion.restaurar', 1, 'Restaurar formación eliminada', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('tipo_documento.leer', 1, 'Ver los tipos de documento vigentes del tenant', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    profesional: 'si',
  }),
  fila('tipo_documento.crear', 1, 'Crear tipos de documento', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('tipo_documento.actualizar', 1, 'Editar tipos de documento', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('tipo_documento.eliminar', 1, 'Eliminar tipos de documento', {
    presidencia: 'a_definir',
    secretaria: 'a_definir',
  }),
  fila('tipo_documento.restaurar', 1, 'Restaurar tipos de documento eliminados', {
    presidencia: 'a_definir',
    secretaria: 'a_definir',
  }),
  fila('documento.leer', 1, 'Ver documentación presentada y faltante de todos los legajos', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    profesional: 'propio',
  }),
  fila('documento.crear', 1, 'Registrar documentación presentada por el personal', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
  }),
  fila('documento.actualizar', 1, 'Corregir metadatos de documentación registrada', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
  }),
  fila('documento.presentar', 1, 'Presentar y re-presentar documentación del propio legajo', {
    profesional: 'propio',
  }),
  fila('documento.eliminar', 1, 'Eliminar documentación registrada', {
    presidencia: 'a_definir',
    secretaria: 'a_definir',
  }),
  fila('documento.restaurar', 1, 'Restaurar documentación eliminada', {
    presidencia: 'a_definir',
    secretaria: 'a_definir',
  }),
  fila('documento.revisar', 1, 'Aprobar, observar o rechazar documentación del legajo', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'a_definir',
  }),
  fila('formacion.validar', 1, 'Validar o revocar la validación de formación del legajo', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'a_definir',
  }),
  fila('panel.leer', 1, 'Ver el panel operativo de inicio', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
    administrador_institucion: 'a_definir',
  }),
  fila('profesional.exportar', 1, 'Exportar el listado de legajos en CSV', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
    administrador_institucion: 'a_definir',
  }),
  fila('credencial.leer', 1, 'Ver credenciales de los legajos', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'si',
    profesional: 'propio',
  }),
  fila('credencial.emitir', 1, 'Emitir la credencial digital', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('credencial.revocar', 1, 'Revocar la credencial digital', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('verificacion.consultar', 1, 'Verificar el token del QR de una credencial', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    administrador_institucion: 'si',
    profesional: 'si',
    paciente: 'si',
    publico: 'si',
  }),
  fila('padron.leer', 1, 'Consultar el padrón de habilitados', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    administrador_institucion: 'si',
    profesional: 'si',
    paciente: 'si',
    publico: 'si',
  }),

  // ── Etapa 2: agenda de turnos ─────────────────────────────────────────
  fila('horario.leer', 2, 'Ver horarios de atención de la agenda', {
    profesional: 'propio',
  }),
  fila('horario.crear', 2, 'Configurar horarios de atención', {
    profesional: 'propio',
  }),
  fila('horario.actualizar', 2, 'Editar horarios de atención', {
    profesional: 'propio',
  }),
  fila('horario.eliminar', 2, 'Eliminar horarios de atención', {
    profesional: 'propio',
  }),
  fila('bloqueo.leer', 2, 'Ver bloqueos de la agenda', {
    profesional: 'propio',
  }),
  fila('bloqueo.crear', 2, 'Crear bloqueos de la agenda', {
    profesional: 'propio',
  }),
  fila('bloqueo.actualizar', 2, 'Editar bloqueos de la agenda', {
    profesional: 'propio',
  }),
  fila('bloqueo.eliminar', 2, 'Eliminar bloqueos de la agenda', {
    profesional: 'propio',
  }),
  fila('turno.leer', 2, 'Ver la agenda y quién reservó', {
    profesional: 'propio',
    paciente: 'propio',
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('turno.crear', 2, 'Reservar un turno o darlo de alta manualmente en la propia agenda', {
    profesional: 'propio',
    paciente: 'si',
    publico: 'si',
  }),
  fila('turno.actualizar', 2, 'Confirmar, reprogramar o cancelar un turno', {
    profesional: 'propio',
    paciente: 'propio',
  }),
  fila('turno.eliminar', 2, 'Eliminar un turno', {}),
  fila('paciente.leer', 2, 'Ver pacientes de la agenda', {
    profesional: 'propio',
  }),
  fila('paciente.crear', 2, 'Registrar pacientes', {
    profesional: 'propio',
  }),
  fila('paciente.actualizar', 2, 'Editar pacientes', {
    profesional: 'propio',
  }),
  fila('notificacion.leer', 2, 'Ver notificaciones de turnos', {
    profesional: 'propio',
  }),
  fila(
    'integracion.conectar',
    2,
    'Conectar, ver estado, reconectar o desconectar Google Calendar propio',
    {
      profesional: 'propio',
    },
  ),

  // ── Etapa 3: portal público ───────────────────────────────────────────
  fila(
    'contenido.leer',
    3,
    'Leer contenidos del portal en administración, incluidos los no publicados',
    {
      presidencia: 'si',
      secretaria: 'si',
      tesoreria: 'a_definir',
    },
  ),
  fila('contenido.crear', 3, 'Publicar cursos, eventos, autoridades y legislación', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('contenido.actualizar', 3, 'Editar contenidos del portal', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('contenido.eliminar', 3, 'Eliminar (borrado lógico) contenidos del portal', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'a_definir',
  }),
  fila('contenido.restaurar', 3, 'Restaurar contenidos eliminados', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('contenido_publico.leer', 3, 'Ver contenidos publicados del portal', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    administrador_institucion: 'si',
    profesional: 'si',
    paciente: 'si',
    publico: 'si',
  }),
  fila('solicitud_matriculacion.registrar', 3, 'Enviar la solicitud pública de matriculación', {
    publico: 'si',
  }),
  fila('solicitud_matriculacion.leer', 3, 'Leer solicitudes de matriculación', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'a_definir',
  }),
  fila(
    'solicitud_matriculacion.resolver',
    3,
    'Observar, aprobar o rechazar solicitudes de matriculación',
    {
      presidencia: 'si',
      secretaria: 'si',
      administrador_institucion: 'a_definir',
    },
  ),
  fila('sugerencia.registrar', 3, 'Enviar una queja o sugerencia identificada', {
    profesional: 'propio',
    paciente: 'a_definir',
    publico: 'a_definir',
  }),
  fila('sugerencia.leer', 3, 'Leer quejas y sugerencias del tenant', {
    presidencia: 'si',
    secretaria: 'a_definir',
    tesoreria: 'a_definir',
    administrador_institucion: 'a_definir',
  }),
  fila('sugerencia.gestionar', 3, 'Gestionar estado y respuesta de quejas y sugerencias', {
    presidencia: 'si',
    secretaria: 'a_definir',
    tesoreria: 'a_definir',
    administrador_institucion: 'a_definir',
  }),
  fila('sugerencia.restaurar', 3, 'Restaurar quejas o sugerencias eliminadas', {
    presidencia: 'si',
  }),
  fila('disertante.leer', 3, 'Listar y consultar el catálogo interno de disertantes', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('disertante.crear', 3, 'Crear disertantes internos o externos', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('disertante.actualizar', 3, 'Editar disertantes y asignarlos a cursos o eventos', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('disertante.eliminar', 3, 'Eliminar lógicamente disertantes', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('convocatoria.leer', 3, 'Consultar la convocatoria interna de un curso', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('convocatoria.actualizar', 3, 'Configurar o reemplazar la convocatoria de un curso', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('inscripcion.leer', 3, 'Listar y consultar inscripciones a cursos', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    profesional: 'propio',
  }),
  fila('inscripcion.crear', 3, 'Registrar inscripciones manuales o autoinscripciones', {
    presidencia: 'si',
    secretaria: 'si',
    profesional: 'propio',
  }),
  fila('inscripcion.actualizar', 3, 'Confirmar o cancelar inscripciones', {
    presidencia: 'si',
    secretaria: 'si',
  }),
  fila('inscripcion.cobrar', 3, 'Registrar el cobro y comprobante interno de una inscripción', {
    tesoreria: 'si',
  }),
  fila('declaracion_jurada.leer', 3, 'Consultar declaraciones juradas de atención del tenant', {
    presidencia: 'si',
    secretaria: 'si',
    administrador_institucion: 'si',
    profesional: 'propio',
  }),
  fila('declaracion_jurada.presentar', 3, 'Presentar y firmar la declaración jurada propia', {
    profesional: 'propio',
  }),
  fila(
    'declaracion_jurada_texto.leer',
    3,
    'Leer el texto vigente de la declaración jurada de atención',
    {
      presidencia: 'si',
      secretaria: 'si',
      administrador_institucion: 'si',
      profesional: 'propio',
    },
  ),
  fila(
    'declaracion_jurada_texto.gestionar',
    3,
    'Crear versiones del texto configurable de la declaración jurada',
    {
      presidencia: 'si',
      administrador_institucion: 'si',
    },
  ),
  fila('perfil_publico.leer', 3, 'Ver el perfil público de un profesional habilitado', {
    presidencia: 'si',
    secretaria: 'si',
    tesoreria: 'si',
    administrador_institucion: 'si',
    profesional: 'si',
    paciente: 'si',
    publico: 'si',
  }),

  // ── Etapa 4: historia clínica ─────────────────────────────────────────
  // Interfaz común reconciliada 2026-12-26 (spec etapa 4 §3): historia.leer/escribir/exportar
  // cubren todo el agregado clínico del profesional tratante; no existen acciones de
  // edición/eliminación porque el registro es append-only. plantilla_hc.base queda
  // conceptual: la administración de bases de plataforma está diferida (spec anexo B §10)
  // y no habilita ningún endpoint, así que no se sincroniza todavía.
  fila('historia.leer', 4, 'Leer historias clínicas propias, encuentros y respuestas', {
    profesional: 'propio',
  }),
  fila(
    'historia.escribir',
    4,
    'Abrir historias, atender turnos, registrar encuentros y evoluciones',
    {
      profesional: 'propio',
    },
  ),
  fila('historia.exportar', 4, 'Exportar el documento clínico de un encuentro propio', {
    profesional: 'propio',
  }),
  fila('consentimiento.registrar', 4, 'Registrar consentimientos informados firmados', {
    profesional: 'propio',
  }),
  fila('consentimiento.revocar', 4, 'Revocar consentimientos con motivo', {
    profesional: 'propio',
  }),
  fila('afeccion.leer', 4, 'Leer afecciones registradas en la historia', {
    profesional: 'propio',
  }),
  fila('afeccion.escribir', 4, 'Registrar, actualizar, resolver o anular afecciones por eventos', {
    profesional: 'propio',
  }),
  fila('catalogo.leer', 4, 'Leer los catálogos de la historia clínica (CIE-10, zonas)', {
    profesional: 'si',
  }),
  fila('plantilla_hc.leer', 4, 'Leer definiciones de plantillas y catálogos de historia clínica', {
    administrador_institucion: 'si',
    profesional: 'si',
  }),
  fila('plantilla_hc.administrar', 4, 'Crear y editar plantillas de historia clínica del tenant', {
    administrador_institucion: 'si',
  }),
  fila('plantilla_hc.publicar', 4, 'Publicar o retirar versiones de plantilla del tenant', {
    administrador_institucion: 'si',
  }),
  fila('catalogo_hc.ajustar', 4, 'Ajustar catálogos de historia clínica del tenant', {
    administrador_institucion: 'si',
  }),

  // ── Etapa 5: gestión económica ────────────────────────────────────────
  fila('movimiento.leer', 5, 'Consultar fondos, recaudación y gastos', {
    tesoreria: 'si',
    presidencia: 'a_definir',
    secretaria: 'a_definir',
  }),
  fila('movimiento.crear', 5, 'Registrar ingresos y gastos', {
    tesoreria: 'si',
    presidencia: 'a_definir',
    secretaria: 'a_definir',
  }),
  fila('movimiento.actualizar', 5, 'Corregir movimientos', {}),
  fila('movimiento.eliminar', 5, 'Eliminar movimientos', {}),
  fila('cuota.leer', 5, 'Ver estado de cuotas de los matriculados', {
    tesoreria: 'si',
    presidencia: 'a_definir',
    secretaria: 'a_definir',
    profesional: 'a_definir',
  }),
  fila('cuota.crear', 5, 'Generar cuotas', {
    tesoreria: 'si',
  }),
  fila('cuota.actualizar', 5, 'Gestionar cuotas (pagos, estados)', {
    tesoreria: 'si',
  }),
  fila('cuota.eliminar', 5, 'Eliminar cuotas', {
    tesoreria: 'a_definir',
  }),

  // ── Etapa 6: comisión por uso (solo permisos; la funcionalidad no se implementa) ──
  fila(
    'contrato_plataforma.leer',
    6,
    'Ver contratos con la plataforma (la institución, los suyos, en solo lectura)',
    {
      administrador_plataforma: 'si',
      presidencia: 'si',
      secretaria: 'si',
      tesoreria: 'si',
      administrador_institucion: 'si',
    },
  ),
  fila('contrato_plataforma.crear', 6, 'Crear contratos de plataforma', {
    administrador_plataforma: 'si',
  }),
  fila('contrato_plataforma.actualizar', 6, 'Editar contratos de plataforma', {
    administrador_plataforma: 'si',
  }),
  fila(
    'factura_plataforma.leer',
    6,
    'Ver facturas mensuales de plataforma (la institución, las suyas, en solo lectura)',
    {
      administrador_plataforma: 'si',
      presidencia: 'si',
      secretaria: 'si',
      tesoreria: 'si',
      administrador_institucion: 'si',
    },
  ),
  fila('factura_plataforma.crear', 6, 'Emitir facturas de plataforma', {
    administrador_plataforma: 'si',
  }),
  fila('solicitud_alta.leer', 6, 'Ver solicitudes de alta de socios', {
    administrador_plataforma: 'si',
    administrador_institucion: 'propio',
  }),
  fila('solicitud_alta.crear', 6, 'Enviar solicitudes de alta de socios', {
    administrador_institucion: 'si',
  }),
  fila('solicitud_alta.resolver', 6, 'Aprobar o rechazar solicitudes de alta de socios', {
    administrador_plataforma: 'si',
  }),
  fila('reporte_uso.leer', 6, 'Consultar el reporte de comisión por uso entre instituciones', {
    administrador_plataforma: 'si',
  }),
];

const codigos = new Set<string>();
for (const f of MATRIZ) {
  if (codigos.has(f.permiso)) throw new Error(`Permiso duplicado en la matriz: ${f.permiso}`);
  codigos.add(f.permiso);
}

/** Actores con alcance si o propio para un permiso, según la matriz. */
export function actoresConAcceso(permiso: string): Actor[] {
  const filaEncontrada = MATRIZ.find((f) => f.permiso === permiso);
  if (!filaEncontrada) return [];
  return ACTORES.filter((a) => {
    const alcance = filaEncontrada.alcances[a];
    return alcance === 'si' || alcance === 'propio';
  });
}
