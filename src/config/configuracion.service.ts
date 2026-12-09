import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Configuracion } from './configuracion';

export const CONFIGURACION = Symbol('CONFIGURACION');

@Injectable()
export class ConfiguracionService {
  constructor(private readonly config: ConfigService) {}
  obtener(): Configuracion {
    return this.config.get<Configuracion>('configuracion') as Configuracion;
  }
}

export function obtenerConfiguracion(config: ConfigService): Configuracion {
  return config.get<Configuracion>('configuracion') as Configuracion;
}
