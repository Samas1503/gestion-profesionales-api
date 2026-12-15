// Datos ficticios del seed de desarrollo (D14, §5 del plan de fase 1).
// Nada de datos reales: nombres «Ejemplo», documentos «00.000.0xx»,
// teléfonos +540000000000 y correos @ejemplo.invalid. Sin montos.
import { randomBytes } from 'node:crypto';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_B_ID,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../modules/auth/drivers/usuarios-dev';

export { TENANT_DEMO_ID, TENANT_DEMO_B_ID };

// Configuración operativa de los tenants demo (ADR 0020): se siembra en
// <schema>.configuracion(datos). Incluye credencial.urlVerificacionBase, que
// antes vivía en public.tenants.configuracion; esa columna ya no se siembra.
export const CONFIGURACION_TENANT_SEED: Record<string, unknown> = {
  credencial: {
    // En un entorno desplegado la base tiene que ser la URL pública del frontend
    // (https), porque el QR de la credencial se genera con ella y el navegador
    // del verificador la abre tal cual. SEED_VERIFICACION_BASE_URL la ajusta sin
    // tocar código; el default localhost sirve al desarrollo local.
    urlVerificacionBase:
      process.env.SEED_VERIFICACION_BASE_URL ?? 'http://localhost:3000/verificar',
  },
};

const PROF = '30000000-0000-4000-8000-00000000';
const TIPO = '40000000-0000-4000-8000-00000000';
const DOC = '50000000-0000-4000-8000-00000000';
const CRED = '60000000-0000-4000-8000-00000000';
const FORM = '70000000-0000-4000-8000-00000000';
const CONT = '80000000-0000-4000-8000-00000000';
const HOR = '90000000-0000-4000-8000-00000000';

function id(base: string, n: number): string {
  return `${base}${String(n).padStart(4, '0')}`;
}

export function tokenAleatorio(): string {
  return randomBytes(32).toString('base64url');
}

export type ProfesionalSeed = {
  id: string;
  tenantId: string;
  userId: string | null;
  nombreCompleto: string;
  nombre: string;
  apellido: string;
  matricula: string;
  estadoHabilitacion: 'habilitado' | 'no_habilitado' | 'pendiente';
  fechaAltaMatricula: string;
  especialidades: string[];
  lugarAtencion: string;
  datos: Record<string, unknown>;
  datosPersonales: {
    dni: string;
    fechaNacimiento: string;
    telefono: string;
    email: string;
    domicilio: string;
  };
};

const NOMBRES = [
  'Ana',
  'Bruno',
  'Carla',
  'Diego',
  'Elena',
  'Fabio',
  'Gabriela',
  'Hugo',
  'Inés',
  'Jorge',
  'Karina',
  'Luis',
  'María',
  'Nicolás',
  'Olga',
  'Pablo',
  'Quintín',
  'Rosa',
  'Sergio',
  'Teresa',
  'Ulises',
  'Valeria',
  'Walter',
  'Ximena',
  'Yanina',
  'Zoe',
  'Adrián',
  'Beatriz',
  'César',
  'Delfina',
];
const APELLIDOS = ['Ejemplo', 'Ficticio', 'Muestra', 'Prueba'];

function construirProfesional(
  tenantId: string,
  indice: number,
  correlativo: number,
  userId: string | null,
): ProfesionalSeed {
  const nombre = NOMBRES[(indice - 1) % NOMBRES.length];
  const apellido = APELLIDOS[(indice - 1) % APELLIDOS.length];
  const minuscula = `${nombre}.${apellido}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const estado: ProfesionalSeed['estadoHabilitacion'] =
    indice % 5 === 0 ? 'pendiente' : indice % 5 === 4 ? 'no_habilitado' : 'habilitado';
  const anioAlta = 2015 + (indice % 9);
  const mes = String((indice % 12) + 1).padStart(2, '0');
  return {
    id: id(PROF, correlativo),
    tenantId,
    userId,
    nombreCompleto: `${nombre} ${apellido}`,
    nombre,
    apellido,
    matricula: `MP-${String(indice).padStart(4, '0')}`,
    estadoHabilitacion: estado,
    fechaAltaMatricula: `${anioAlta}-${mes}-15`,
    especialidades: ['Podología general', ...(indice % 3 === 0 ? ['Podología deportiva'] : [])],
    lugarAtencion: `Consultorio Ejemplo ${indice}, Calle Ficticia ${indice}, San Salvador de Jujuy`,
    datos: {
      domicilio: `Calle Ejemplo ${100 + indice}`,
      telefono: '+540000000000',
      email: `${minuscula}@ejemplo.invalid`,
      fecha_matriculacion: `${anioAlta}-${mes}-15`,
      especialidad: 'Podología general',
    },
    datosPersonales: {
      dni: `00.000.${String(indice).padStart(3, '0')}`,
      fechaNacimiento: `198${indice % 10}-0${(indice % 9) + 1}-1${indice % 9}`,
      telefono: '+540000000000',
      email: `${minuscula}@ejemplo.invalid`,
      domicilio: `Calle Ejemplo ${100 + indice}, San Salvador de Jujuy`,
    },
  };
}

// ~30 legajos en el tenant demo: MP-0001 vinculado al usuario dev «profesional».
export function profesionalesDemo(): ProfesionalSeed[] {
  const lista: ProfesionalSeed[] = [];
  for (let i = 1; i <= 30; i++) {
    lista.push(
      construirProfesional(TENANT_DEMO_ID, i, i, i === 1 ? USUARIOS_DEV['profesional'] : null),
    );
  }
  return lista;
}

// 5 legajos en el tenant de aislamiento demo-b (matrículas MP-0101 en adelante).
export function profesionalesDemoB(): ProfesionalSeed[] {
  const lista: ProfesionalSeed[] = [];
  for (let i = 1; i <= 5; i++) {
    const p = construirProfesional(TENANT_DEMO_B_ID, i + 100, 100 + i, null);
    p.matricula = `MP-${String(100 + i).padStart(4, '0')}`;
    if (i === 1) p.userId = USUARIOS_DEV['profesional-b'];
    lista.push(p);
  }
  return lista;
}

export const TIPOS_DOCUMENTO_DEMO = [
  { id: id(TIPO, 1), codigo: 'titulo', nombre: 'Título habilitante', obligatorio: true },
  {
    id: id(TIPO, 2),
    codigo: 'documento_identidad',
    nombre: 'Documento de identidad',
    obligatorio: true,
  },
  {
    id: id(TIPO, 3),
    codigo: 'certificado_antecedentes',
    nombre: 'Certificado de antecedentes',
    obligatorio: false,
  },
  { id: id(TIPO, 4), codigo: 'foto_carnet', nombre: 'Foto carnet', obligatorio: false },
];

export const TIPOS_DOCUMENTO_DEMO_B = [
  { id: id(TIPO, 101), codigo: 'titulo', nombre: 'Título habilitante', obligatorio: true },
  {
    id: id(TIPO, 102),
    codigo: 'documento_identidad',
    nombre: 'Documento de identidad',
    obligatorio: true,
  },
];

export type DocumentoSeed = {
  id: string;
  tenantId: string;
  profesionalId: string;
  tipoDocumentoId: string;
  estado: 'presentado' | 'aprobado';
  anio: number | null;
};

// Reparto determinista: la mayoría presentó el título, algunos deben uno o los
// dos tipos obligatorios, así el listado de faltantes tiene casos variados.
export function documentosDe(
  profesionales: ProfesionalSeed[],
  tipos: { id: string; codigo: string }[],
  baseCorrelativo: number,
): DocumentoSeed[] {
  const titulo = tipos.find((t) => t.codigo === 'titulo');
  const identidad = tipos.find((t) => t.codigo === 'documento_identidad');
  if (!titulo || !identidad) throw new Error('Faltan tipos obligatorios en el seed');
  const documentos: DocumentoSeed[] = [];
  let n = baseCorrelativo;
  profesionales.forEach((p, idx) => {
    const i = idx + 1;
    // Los faltantes se derivan por ausencia de aprobado: no se siembra ninguna
    // fila ficticia para quien debe el tipo. Se mezclan aprobados y algunos en revisión.
    if (i % 4 !== 0) {
      documentos.push({
        id: id(DOC, ++n),
        tenantId: p.tenantId,
        profesionalId: p.id,
        tipoDocumentoId: titulo.id,
        estado: i % 5 === 0 ? 'presentado' : 'aprobado',
        anio: 2024 + (i % 2),
      });
    }
    if (i % 3 !== 0) {
      documentos.push({
        id: id(DOC, ++n),
        tenantId: p.tenantId,
        profesionalId: p.id,
        tipoDocumentoId: identidad.id,
        estado: i % 7 === 0 ? 'presentado' : 'aprobado',
        anio: null,
      });
    }
  });
  return documentos;
}

export type CredencialSeed = {
  id: string;
  tenantId: string;
  profesionalId: string;
  token: string;
};

// Credenciales vigentes para la mitad de los habilitados.
export function credencialesDe(
  profesionales: ProfesionalSeed[],
  baseCorrelativo: number,
): CredencialSeed[] {
  return profesionales
    .filter((p) => p.estadoHabilitacion === 'habilitado')
    .filter((_, idx) => idx % 2 === 0)
    .map((p, idx) => ({
      id: id(CRED, baseCorrelativo + idx + 1),
      tenantId: p.tenantId,
      profesionalId: p.id,
      token: tokenAleatorio(),
    }));
}

export type FormacionSeed = {
  id: string;
  tenantId: string;
  profesionalId: string;
  tipo: 'especializacion' | 'diploma' | 'curso' | 'otro';
  titulo: string;
  institucion: string;
  fecha: string | null;
  anio: number | null;
  horas: number | null;
  detalle: string | null;
  documentoId: string | null;
  estadoValidacion: 'pendiente' | 'validada';
};

// Formación variada: con y sin respaldo documental (el respaldo es siempre un
// documento del mismo profesional, como exige la FK compuesta).
export function formacionesDe(
  profesionales: ProfesionalSeed[],
  documentos: DocumentoSeed[],
  baseCorrelativo: number,
): FormacionSeed[] {
  const formaciones: FormacionSeed[] = [];
  let n = baseCorrelativo;
  profesionales.forEach((p, idx) => {
    const i = idx + 1;
    const documentoTitulo = documentos.find(
      (d) => d.profesionalId === p.id && d.estado === 'aprobado' && d.anio !== null,
    );
    formaciones.push({
      id: id(FORM, ++n),
      tenantId: p.tenantId,
      profesionalId: p.id,
      tipo: 'diploma',
      titulo: 'Podólogo Universitario',
      institucion: 'Universidad Ejemplo',
      fecha: null,
      anio: 2010 + (i % 10),
      horas: null,
      detalle: null,
      documentoId: documentoTitulo ? documentoTitulo.id : null,
      estadoValidacion: documentoTitulo ? 'validada' : 'pendiente',
    });
    if (i % 2 === 0) {
      formaciones.push({
        id: id(FORM, ++n),
        tenantId: p.tenantId,
        profesionalId: p.id,
        tipo: 'curso',
        titulo: 'Curso de actualización ficticio',
        institucion: 'Instituto Ejemplo',
        fecha: `202${i % 5}-06-20`,
        anio: null,
        horas: 40,
        detalle: 'Curso ficticio de ejemplo para el seed de desarrollo.',
        documentoId: null,
        estadoValidacion: 'pendiente',
      });
    }
    if (i % 5 === 0) {
      formaciones.push({
        id: id(FORM, ++n),
        tenantId: p.tenantId,
        profesionalId: p.id,
        tipo: i % 10 === 0 ? 'especializacion' : 'otro',
        titulo: 'Certificación ficticia de ejemplo',
        institucion: 'Instituto Ejemplo',
        fecha: null,
        anio: 2022,
        horas: null,
        detalle: null,
        documentoId: null,
        estadoValidacion: 'pendiente',
      });
    }
  });
  return formaciones;
}

export type ContenidoSeed = {
  id: string;
  tenantId: string;
  tipo: 'autoridad' | 'legislacion' | 'curso' | 'evento';
  titulo: string;
  cuerpo: string | null;
  publicado: boolean;
  inicio: string | null;
  fin: string | null;
  abiertoOtrasProvincias: boolean;
};

export function contenidosDemo(): ContenidoSeed[] {
  const t = TENANT_DEMO_ID;
  let n = 0;
  const c = (parcial: Omit<ContenidoSeed, 'id' | 'tenantId'>): ContenidoSeed => ({
    id: id(CONT, ++n),
    tenantId: t,
    ...parcial,
  });
  return [
    c({
      tipo: 'autoridad',
      titulo: 'Presidencia del Colegio',
      cuerpo: 'Autoridad ficticia de ejemplo. Contacto institucional de ejemplo.',
      publicado: true,
      inicio: null,
      fin: null,
      abiertoOtrasProvincias: false,
    }),
    c({
      tipo: 'autoridad',
      titulo: 'Secretaría del Colegio',
      cuerpo: null,
      publicado: false,
      inicio: null,
      fin: null,
      abiertoOtrasProvincias: false,
    }),
    c({
      tipo: 'autoridad',
      titulo: 'Ente regulador provincial de la profesión',
      cuerpo:
        'El Colegio es el ente regulador provincial de la profesión. No es una institución educativa: no dicta la carrera ni otorga el título de grado. Contenido editorial ficticio y configurable desde la administración de contenidos.',
      publicado: true,
      inicio: null,
      fin: null,
      abiertoOtrasProvincias: false,
    }),
    c({
      tipo: 'legislacion',
      titulo: 'Ley 5784/18 y verificación de credencial',
      cuerpo:
        'El Colegio se crea por la Ley 5784/18. Antes de atenderse: 1) pedí al profesional su credencial del Colegio; 2) escaneá el código QR de la credencial con el teléfono o abrí la dirección de verificación; 3) comprobá que la verificación confirme la habilitación y que el nombre y la matrícula coincidan con quien atiende; 4) ante cualquier duda, buscá la matrícula en el padrón público. Contenido editorial configurable desde la administración de contenidos.',
      publicado: true,
      inicio: null,
      fin: null,
      abiertoOtrasProvincias: false,
    }),
    c({
      tipo: 'curso',
      titulo: 'Curso ficticio de actualización',
      cuerpo: 'Contenido ficticio del curso de ejemplo.',
      publicado: true,
      inicio: '2027-03-01T09:00:00-03:00',
      fin: '2027-03-02T18:00:00-03:00',
      abiertoOtrasProvincias: true,
    }),
    c({
      tipo: 'curso',
      titulo: 'Curso ficticio terminado',
      cuerpo: null,
      publicado: true,
      inicio: '2020-03-01T09:00:00-03:00',
      fin: '2020-03-02T18:00:00-03:00',
      abiertoOtrasProvincias: false,
    }),
    c({
      tipo: 'curso',
      titulo: 'Curso ficticio no publicado',
      cuerpo: null,
      publicado: false,
      inicio: '2027-05-01T09:00:00-03:00',
      fin: '2027-05-01T18:00:00-03:00',
      abiertoOtrasProvincias: false,
    }),
    c({
      tipo: 'evento',
      titulo: 'Jornada ficticia anual',
      cuerpo: 'Jornada ficticia de ejemplo abierta a otras provincias.',
      publicado: true,
      inicio: '2027-08-10T09:00:00-03:00',
      fin: '2027-08-11T20:00:00-03:00',
      abiertoOtrasProvincias: true,
    }),
    c({
      tipo: 'evento',
      titulo: 'Evento ficticio terminado',
      cuerpo: null,
      publicado: true,
      inicio: '2019-11-01T09:00:00-03:00',
      fin: '2019-11-01T20:00:00-03:00',
      abiertoOtrasProvincias: false,
    }),
  ];
}

export function contenidosDemoB(): ContenidoSeed[] {
  return [
    {
      id: id(CONT, 101),
      tenantId: TENANT_DEMO_B_ID,
      tipo: 'autoridad',
      titulo: 'Autoridades ficticias del colegio demo B',
      cuerpo: null,
      publicado: true,
      inicio: null,
      fin: null,
      abiertoOtrasProvincias: false,
    },
  ];
}

// Membresías del seed por clave dev (§5 del plan y D24).
export const MEMBRESIAS_DEV: {
  clave: ClaveUsuarioDev;
  tenantId: string;
  rol: string;
}[] = [
  { clave: 'presidencia', tenantId: TENANT_DEMO_ID, rol: 'presidencia' },
  { clave: 'secretaria', tenantId: TENANT_DEMO_ID, rol: 'secretaria' },
  { clave: 'tesoreria', tenantId: TENANT_DEMO_ID, rol: 'tesoreria' },
  { clave: 'profesional', tenantId: TENANT_DEMO_ID, rol: 'profesional' },
  { clave: 'profesional-sin-legajo', tenantId: TENANT_DEMO_ID, rol: 'profesional' },
  { clave: 'paciente', tenantId: TENANT_DEMO_ID, rol: 'paciente' },
  { clave: 'multi-tenant', tenantId: TENANT_DEMO_ID, rol: 'secretaria' },
  { clave: 'multi-tenant', tenantId: TENANT_DEMO_B_ID, rol: 'secretaria' },
  { clave: 'secretaria-b', tenantId: TENANT_DEMO_B_ID, rol: 'secretaria' },
  {
    clave: 'administrador-institucion',
    tenantId: TENANT_DEMO_ID,
    rol: 'administrador_institucion',
  },
  { clave: 'presidencia-b', tenantId: TENANT_DEMO_B_ID, rol: 'presidencia' },
  { clave: 'tesoreria-b', tenantId: TENANT_DEMO_B_ID, rol: 'tesoreria' },
  {
    clave: 'administrador-institucion-b',
    tenantId: TENANT_DEMO_B_ID,
    rol: 'administrador_institucion',
  },
  { clave: 'profesional-b', tenantId: TENANT_DEMO_B_ID, rol: 'profesional' },
  { clave: 'paciente-b', tenantId: TENANT_DEMO_B_ID, rol: 'paciente' },
  { clave: 'pendiente-validacion', tenantId: TENANT_DEMO_ID, rol: 'paciente' },
];

export type HorarioSeed = {
  id: string;
  tenantId: string;
  profesionalId: string;
  diaSemana: number;
  horaInicioMin: number;
  horaFinMin: number;
  duracionTurnoMinutos: number;
};

export type TurnoSeed = {
  tenantId: string;
  profesionalId: string;
  documentoTipo: string;
  documentoNumero: string;
  nombreCompleto: string;
  telefono: string;
  diaSemana: number; // próximo día de semana futuro (1=lunes … 7=domingo)
  horaMin: number;
  duracionMin: number;
};

/**
 * Agenda ficticia de la etapa 2 (diseño de franjas PA-2.1): los primeros tres
 * legajos habilitados del tenant demo atienden de lunes a viernes, mañana y
 * tarde con turnos de 30 minutos. Los horarios son los que hacen reservable la
 * agenda en desarrollo; sin ellos la disponibilidad pública sale vacía.
 */
export function horariosDemo(): HorarioSeed[] {
  const lista: HorarioSeed[] = [];
  let correlativo = 0;
  for (const indiceProfesional of [1, 2, 3]) {
    const profesionalId = id(PROF, indiceProfesional);
    for (let diaSemana = 1; diaSemana <= 5; diaSemana++) {
      correlativo += 1;
      lista.push({
        id: id(HOR, correlativo),
        tenantId: TENANT_DEMO_ID,
        profesionalId,
        diaSemana,
        horaInicioMin: 8 * 60,
        horaFinMin: 12 * 60,
        duracionTurnoMinutos: 30,
      });
      correlativo += 1;
      lista.push({
        id: id(HOR, correlativo),
        tenantId: TENANT_DEMO_ID,
        profesionalId,
        diaSemana,
        horaInicioMin: 14 * 60,
        horaFinMin: 18 * 60,
        duracionTurnoMinutos: 30,
      });
    }
  }
  return lista;
}

/**
 * Turnos ficticios ya agendados para que la agenda del profesional dev y la
 * disponibilidad pública muestren ocupación real. Las fechas se calculan en
 * runtime como el próximo día de semana futuro, así el seed no envejece.
 * Sin recordatorios (los instantes van en NULL) ni datos reales.
 */
export function turnosDemo(): TurnoSeed[] {
  return [
    {
      tenantId: TENANT_DEMO_ID,
      profesionalId: id(PROF, 1),
      documentoTipo: 'DNI',
      documentoNumero: '10000001',
      nombreCompleto: 'Paciente Ejemplo Uno',
      telefono: '+540000000000',
      diaSemana: 1,
      horaMin: 9 * 60,
      duracionMin: 30,
    },
    {
      tenantId: TENANT_DEMO_ID,
      profesionalId: id(PROF, 1),
      documentoTipo: 'DNI',
      documentoNumero: '10000002',
      nombreCompleto: 'Paciente Ejemplo Dos',
      telefono: '+540000000000',
      diaSemana: 2,
      horaMin: 15 * 60,
      duracionMin: 30,
    },
    {
      tenantId: TENANT_DEMO_ID,
      profesionalId: id(PROF, 2),
      documentoTipo: 'DNI',
      documentoNumero: '10000001',
      nombreCompleto: 'Paciente Ejemplo Uno',
      telefono: '+540000000000',
      diaSemana: 3,
      horaMin: 10 * 60,
      duracionMin: 30,
    },
  ];
}
