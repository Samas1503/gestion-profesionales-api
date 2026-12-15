/** Modelo del importador de usuarios iniciales (comisión directiva y admin). */

export type FilaMiembro = {
  dni: string;
  apellido: string;
  nombres: string;
  titulo: string;
  matricula: string;
  cargo: string;
  domicilio: string;
  telefono: string;
};

export type CredencialGenerada = {
  apellido: string;
  nombres: string;
  username: string;
  dni: string;
  contrasenaInicial: string;
  /** Solo la llenan las altas del padrón (modo --asociados). */
  matricula?: string;
};

export type ConteosUsuarios = {
  filasLeidas: number;
  filasConError: number;
  usuariosCreados: number;
  usuariosActualizados: number;
  contrasenasGeneradas: number;
  legajosVinculados: number;
  /** Filas saltadas porque la persona ya tenía cuenta (cruce por matrícula). */
  omitidos: number;
};

export function conteosVacios(): ConteosUsuarios {
  return {
    filasLeidas: 0,
    filasConError: 0,
    usuariosCreados: 0,
    usuariosActualizados: 0,
    contrasenasGeneradas: 0,
    legajosVinculados: 0,
    omitidos: 0,
  };
}

/** Columnas del CSV de entrada, ya normalizadas (minúsculas, sin tildes). */
export const COLUMNAS_REQUERIDAS = ['dni', 'apellido', 'nombres', 'matricula'] as const;
export const COLUMNAS_OPCIONALES = ['titulo', 'cargo', 'domicilio', 'telefono'] as const;
