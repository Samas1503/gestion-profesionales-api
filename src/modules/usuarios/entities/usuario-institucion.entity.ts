export type EstadoValidacion = 'pendiente' | 'validado' | 'rechazado';
export type EstadoUsuario = 'pendiente' | 'activo' | 'suspendido';

export type UsuarioInstitucion = {
  tenantId: string;
  userId: string;
  estadoValidacion: EstadoValidacion;
  validadoPor: string | null;
  validadoEn: string | null;
  designadoPor: string | null;
};

export type UsuarioListado = {
  userId: string;
  nombreVisible: string;
  email: string | null;
  estado: EstadoUsuario;
  estadoValidacion: EstadoValidacion;
  roles: string[];
};
