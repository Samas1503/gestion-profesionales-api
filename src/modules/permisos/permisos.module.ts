import { Global, Module } from '@nestjs/common';
import { PermisosService } from './permisos.service';

/** Catálogo de permisos y matriz rol × permiso (WI-U). */
@Global()
@Module({ providers: [PermisosService], exports: [PermisosService] })
export class PermisosModule {}
