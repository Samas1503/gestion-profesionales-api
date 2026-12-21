import { ErrorFila, FilaNormalizada, ValorDocumento } from './modelo';
import { Mapeo } from './mapeo/tipos-mapeo';

const MAX_CLAVES_DATOS = 50; // RN-1.11

const PATRON_DOCUMENTO_CELDA = /^(presentado|faltante)(?:\s*\(?\s*((?:19|20)\d{2})\s*\)?)?$/;

/** Acepta ISO (aaaa-mm-dd) o dd/mm/aaaa y devuelve ISO. Otro formato se deja como viene. */
export function normalizarFecha(valor: string): string {
  const crudo = valor.trim();
  const latino = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(crudo);
  if (latino) {
    const [, dia, mes, anio] = latino;
    return `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
  }
  return crudo;
}

export function parsearDocumentoCelda(crudo: string): ValorDocumento | null | 'invalido' {
  const texto = crudo.trim().toLowerCase();
  if (texto === '') return null;
  const m = PATRON_DOCUMENTO_CELDA.exec(texto);
  if (!m) return 'invalido';
  return { estado: m[1] as 'presentado' | 'faltante', anio: m[2] ? Number(m[2]) : null };
}

function vacio(v: string | undefined): boolean {
  return v === undefined || v.trim() === '';
}

/**
 * Traduce las filas crudas del CSV con la capa de mapeo. Las filas inválidas
 * (sin matrícula, estado sin traducción, documento ilegible) se excluyen y se
 * cuentan como errores con número de fila, sin valores personales.
 */
export function normalizarFilas(
  filasCsv: string[][],
  mapeo: Mapeo,
  fuente: string,
): { filas: FilaNormalizada[]; errores: ErrorFila[] } {
  const errores: ErrorFila[] = [];
  const filas: FilaNormalizada[] = [];
  if (filasCsv.length === 0) return { filas, errores };

  const encabezados = filasCsv[0];
  for (let indice = 1; indice < filasCsv.length; indice++) {
    const numeroFila = indice + 1; // el encabezado es la fila 1
    const celdas = filasCsv[indice];
    const fila: FilaNormalizada = {
      fuente,
      fila: numeroFila,
      matricula: '',
      especialidades: [],
      datosPersonales: {},
      documentos: {},
      datosNoMapeados: {},
    };
    let error: ErrorFila['motivo'] | null = null;

    for (let col = 0; col < encabezados.length; col++) {
      const encabezado = encabezados[col];
      const valor = (celdas[col] ?? '').trim();
      const destino = mapeo.columnas[encabezado];
      if (destino === undefined) {
        // Columna no mapeada: se conserva en datos con la clave del encabezado
        // original (máx. 50 claves, RN-1.11). Vacías no ocupan clave.
        if (valor !== '' && Object.keys(fila.datosNoMapeados).length < MAX_CLAVES_DATOS) {
          fila.datosNoMapeados[encabezado] = valor;
        }
        continue;
      }
      if (destino === 'ignorar' || valor === '') continue;

      if (destino.startsWith('documento:')) {
        const codigo = destino.slice('documento:'.length);
        const doc = parsearDocumentoCelda(valor);
        if (doc === 'invalido') {
          error = 'documento_invalido';
          break;
        }
        if (doc) fila.documentos[codigo] = doc;
        continue;
      }

      switch (destino) {
        case 'matricula':
          fila.matricula = valor;
          break;
        case 'nombreCompleto':
          fila.nombreCompleto = valor;
          break;
        case 'nombre':
          fila.nombre = valor;
          break;
        case 'apellido':
          fila.apellido = valor;
          break;
        case 'estadoHabilitacion': {
          const traduccion = mapeo.valoresEstado?.[valor];
          const directo = ['habilitado', 'no_habilitado', 'pendiente'].includes(valor)
            ? (valor as FilaNormalizada['estadoHabilitacion'])
            : undefined;
          const estado = traduccion ?? directo;
          if (!estado) {
            error = 'estado_invalido';
          } else {
            fila.estadoHabilitacion = estado;
          }
          break;
        }
        case 'fechaAltaMatricula':
          fila.fechaAltaMatricula = normalizarFecha(valor);
          break;
        case 'especialidades':
          // Dentro de la celda las especialidades se separan por punto y coma.
          fila.especialidades = valor
            .split(';')
            .map((e) => e.trim())
            .filter((e) => e !== '')
            .slice(0, 20);
          break;
        case 'lugarAtencion':
          fila.lugarAtencion = valor;
          break;
        case 'datosPersonales.dni':
          fila.datosPersonales.dni = valor;
          break;
        case 'datosPersonales.fechaNacimiento':
          fila.datosPersonales.fechaNacimiento = normalizarFecha(valor);
          break;
        case 'datosPersonales.telefono':
          fila.datosPersonales.telefono = valor;
          break;
        case 'datosPersonales.email':
          fila.datosPersonales.email = valor;
          break;
        case 'datosPersonales.domicilio':
          fila.datosPersonales.domicilio = valor;
          break;
        default:
          break;
      }
      if (error) break;
    }

    if (!error && vacio(fila.matricula)) error = 'matricula_faltante';
    if (error) {
      errores.push({ fuente, fila: numeroFila, motivo: error });
      continue;
    }
    filas.push(fila);
  }
  return { filas, errores };
}
