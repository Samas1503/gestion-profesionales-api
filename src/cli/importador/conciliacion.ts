import {
  Conflicto,
  ConflictoTipo,
  FilaNormalizada,
  RegistroFusionado,
  Resolucion,
  ValorDocumento,
} from './modelo';

export function agruparPorMatricula(filas: FilaNormalizada[]): Map<string, FilaNormalizada[]> {
  const grupos = new Map<string, FilaNormalizada[]>();
  for (const fila of filas) {
    const clave = fila.matricula.trim();
    const grupo = grupos.get(clave) ?? [];
    grupo.push(fila);
    grupos.set(clave, grupo);
  }
  return grupos;
}

function idConflicto(n: number): string {
  return `C-${String(n).padStart(6, '0')}`;
}

function distintos<T>(valores: T[]): T[] {
  return [...new Set(valores)];
}

/**
 * Detecta contradicciones por matrícula sin elegir ganadores (RN-1.12):
 * matrícula repetida dentro de una fuente, nombre distinto, habilitación
 * distinta y documento presentado en una fuente y faltante en otra.
 * Los conflictos no llevan valores personales: solo campo, fuentes y filas.
 */
export function detectarConflictos(grupos: Map<string, FilaNormalizada[]>): {
  conflictos: Conflicto[];
  porMatricula: Map<string, Conflicto[]>;
} {
  const conflictos: Conflicto[] = [];
  const porMatricula = new Map<string, Conflicto[]>();
  let contador = 0;

  const registrar = (
    matricula: string,
    tipo: ConflictoTipo,
    campo: string,
    filas: FilaNormalizada[],
  ) => {
    contador += 1;
    const conflicto: Conflicto = {
      id: idConflicto(contador),
      tipo,
      campo,
      fuentes: distintos(filas.map((f) => f.fuente)),
      filas: filas.map((f) => ({ fuente: f.fuente, fila: f.fila })),
    };
    conflictos.push(conflicto);
    const lista = porMatricula.get(matricula) ?? [];
    lista.push(conflicto);
    porMatricula.set(matricula, lista);
  };

  for (const [matricula, filas] of grupos) {
    // Matrícula repetida dentro de una misma fuente.
    const porFuente = new Map<string, FilaNormalizada[]>();
    for (const fila of filas) {
      const lista = porFuente.get(fila.fuente) ?? [];
      lista.push(fila);
      porFuente.set(fila.fuente, lista);
    }
    for (const repetidas of porFuente.values()) {
      if (repetidas.length > 1) {
        registrar(matricula, 'matricula_repetida', 'matricula', repetidas);
      }
    }

    // Nombre distinto entre filas del grupo.
    for (const campo of ['nombreCompleto', 'nombre', 'apellido'] as const) {
      const conValor = filas.filter((f) => f[campo] !== undefined && f[campo] !== '');
      if (distintos(conValor.map((f) => f[campo] as string)).length > 1) {
        registrar(matricula, 'nombre_distinto', campo, conValor);
      }
    }

    // Habilitación distinta.
    const conEstado = filas.filter((f) => f.estadoHabilitacion !== undefined);
    if (distintos(conEstado.map((f) => f.estadoHabilitacion as string)).length > 1) {
      registrar(matricula, 'habilitacion_distinta', 'estadoHabilitacion', conEstado);
    }

    // Documento presentado en una fuente y faltante en otra.
    const codigos = new Set<string>();
    for (const fila of filas)
      for (const codigo of Object.keys(fila.documentos)) codigos.add(codigo);
    for (const codigo of codigos) {
      const conDoc = filas.filter((f) => f.documentos[codigo] !== undefined);
      const estados = distintos(conDoc.map((f) => f.documentos[codigo].estado));
      if (estados.length > 1) {
        registrar(matricula, 'documento_contradictorio', `documento:${codigo}`, conDoc);
      }
    }
  }
  return { conflictos, porMatricula };
}

type Candidato<T> = { valor: T; fuente: string; fila: number };

/**
 * Resuelve un campo con candidatos en conflicto usando la resolución humana:
 * `fuente` elige el valor de esa fuente; `valor` impone un literal.
 */
function resolverCampo<T>(candidatos: Candidato<T>[], resolucion: Resolucion): Candidato<T> | null {
  if (resolucion.valor !== undefined) {
    return { valor: resolucion.valor as unknown as T, fuente: 'resolucion', fila: 0 };
  }
  if (resolucion.fuente !== undefined) {
    return candidatos.find((c) => c.fuente === resolucion.fuente) ?? null;
  }
  return null;
}

function primero<T>(candidatos: Candidato<T>[]): Candidato<T> | null {
  return candidatos.length > 0 ? candidatos[0] : null;
}

/**
 * Fusiona las filas de una matrícula aplicando las resoluciones. Solo se llama
 * cuando TODOS los conflictos del grupo tienen resolución; si falta alguna,
 * devuelve null y no se escribe nada.
 */
export function fusionarGrupo(
  matricula: string,
  filasCrudas: FilaNormalizada[],
  conflictos: Conflicto[],
  resoluciones: Record<string, Resolucion>,
): RegistroFusionado | null {
  for (const conflicto of conflictos) {
    if (!resoluciones[conflicto.id]) return null;
  }

  // Matrícula repetida dentro de una fuente: la resolución elige la fila que
  // queda; las demás filas de esa fuente salen del grupo.
  let filas = [...filasCrudas];
  for (const conflicto of conflictos.filter((c) => c.tipo === 'matricula_repetida')) {
    const resolucion = resoluciones[conflicto.id];
    if (resolucion.fila === undefined) return null;
    const fuente = conflicto.fuentes[0];
    filas = filas.filter((f) => f.fuente !== fuente || f.fila === resolucion.fila);
  }
  if (filas.length === 0) return null;

  const origen: Record<string, string> = {};
  const datos: Record<string, unknown> = {};

  const candidatosDe = <T>(extraer: (f: FilaNormalizada) => T | undefined): Candidato<T>[] =>
    filas
      .map((f) => ({ valor: extraer(f), fuente: f.fuente, fila: f.fila }))
      .filter((c): c is Candidato<T> => c.valor !== undefined && c.valor !== '');

  const campoConConflicto = (campo: string): Conflicto | undefined =>
    conflictos.find((c) => c.campo === campo);

  const tomarTexto = (
    campo: 'nombreCompleto' | 'nombre' | 'apellido' | 'fechaAltaMatricula' | 'lugarAtencion',
  ): string | undefined => {
    const candidatos = candidatosDe((f) => f[campo]);
    if (candidatos.length === 0) return undefined;
    const conflicto = campoConConflicto(campo);
    let elegido: Candidato<string> | null;
    if (conflicto) {
      elegido = resolverCampo(candidatos, resoluciones[conflicto.id]);
    } else {
      elegido = primero(candidatos);
    }
    if (!elegido) return undefined;
    origen[campo] = elegido.fuente;
    return elegido.valor;
  };

  const nombreCompletoCrudo = tomarTexto('nombreCompleto');
  const nombre = tomarTexto('nombre');
  const apellido = tomarTexto('apellido');
  // D16: si no hay nombreCompleto pero sí nombre y apellido, se arma acá.
  const nombreCompleto =
    nombreCompletoCrudo ??
    (nombre && apellido ? `${nombre} ${apellido}` : (nombre ?? apellido ?? ''));

  // Estado de habilitación.
  let estado: RegistroFusionado['estadoHabilitacion'] = 'pendiente';
  const candEstado = candidatosDe((f) => f.estadoHabilitacion);
  if (candEstado.length > 0) {
    const conflicto = campoConConflicto('estadoHabilitacion');
    const elegido = conflicto
      ? resolverCampo(candEstado, resoluciones[conflicto.id])
      : primero(candEstado);
    if (elegido) {
      estado = elegido.valor as RegistroFusionado['estadoHabilitacion'];
      origen.estadoHabilitacion = elegido.fuente;
    }
  }

  // Campos sin conflicto tipificado: queda el primer valor no vacío y su origen.
  const fechaAltaMatricula = tomarTexto('fechaAltaMatricula');
  const lugarAtencion = tomarTexto('lugarAtencion');

  const datosPersonales: RegistroFusionado['datosPersonales'] = {};
  for (const campo of ['dni', 'fechaNacimiento', 'telefono', 'email', 'domicilio'] as const) {
    const candidatos = candidatosDe((f) => f.datosPersonales[campo]);
    const elegido = primero(candidatos);
    if (elegido) {
      datosPersonales[campo] = elegido.valor;
      origen[`datosPersonales.${campo}`] = elegido.fuente;
    }
  }

  // Especialidades: unión sin duplicados, en orden de aparición.
  const especialidades: string[] = [];
  for (const fila of filas) {
    for (const e of fila.especialidades) {
      if (!especialidades.includes(e) && especialidades.length < 20) especialidades.push(e);
    }
  }
  const fuenteEspecialidades = filas.find((f) => f.especialidades.length > 0)?.fuente;
  if (especialidades.length > 0 && fuenteEspecialidades)
    origen.especialidades = fuenteEspecialidades;

  // Documentos por código.
  const codigos = new Set<string>();
  for (const fila of filas) for (const codigo of Object.keys(fila.documentos)) codigos.add(codigo);
  const documentos: Record<string, ValorDocumento> = {};
  for (const codigo of codigos) {
    const candidatos = filas
      .filter((f) => f.documentos[codigo] !== undefined)
      .map((f) => ({ valor: f.documentos[codigo], fuente: f.fuente, fila: f.fila }));
    const conflicto = campoConConflicto(`documento:${codigo}`);
    let elegido: Candidato<ValorDocumento> | null;
    if (conflicto) {
      const resolucion = resoluciones[conflicto.id];
      if (resolucion.valor !== undefined) {
        const texto = resolucion.valor.trim().toLowerCase();
        const anioM = /((?:19|20)\d{2})/.exec(texto);
        elegido = {
          valor: {
            estado: texto.startsWith('presentado') ? 'presentado' : 'faltante',
            anio: anioM ? Number(anioM[1]) : null,
          },
          fuente: 'resolucion',
          fila: 0,
        };
      } else {
        elegido = resolverCampo(candidatos, resolucion);
      }
    } else {
      // Sin contradicción de estado: el primero; el año es el primero disponible.
      const base = primero(candidatos);
      if (base) {
        const anio = candidatos.find((c) => c.valor.anio !== null)?.valor.anio ?? null;
        elegido = { ...base, valor: { estado: base.valor.estado, anio } };
      } else {
        elegido = null;
      }
    }
    if (elegido) {
      documentos[codigo] = elegido.valor;
      origen[`documento:${codigo}`] = elegido.fuente;
    }
  }

  // Columnas no mapeadas: primer valor no vacío por clave, con origen.
  const clavesDatos = new Set<string>();
  for (const fila of filas) for (const k of Object.keys(fila.datosNoMapeados)) clavesDatos.add(k);
  for (const clave of [...clavesDatos].slice(0, 50)) {
    const candidatos = filas
      .filter((f) => f.datosNoMapeados[clave] !== undefined)
      .map((f) => ({ valor: f.datosNoMapeados[clave], fuente: f.fuente, fila: f.fila }));
    const elegido = primero(candidatos);
    if (elegido) {
      datos[clave] = elegido.valor;
      origen[clave] = elegido.fuente;
    }
  }

  datos._origen = origen;

  return {
    matricula,
    nombreCompleto,
    nombre,
    apellido,
    estadoHabilitacion: estado,
    fechaAltaMatricula,
    especialidades,
    lugarAtencion,
    datosPersonales,
    documentos,
    datos,
  };
}
