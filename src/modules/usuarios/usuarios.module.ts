import { Module } from '@nestjs/common';
import { ComunModule } from '../../common/comun.module';
import { AuthModule } from '../auth/auth.module';
import { UsuariosController } from './controllers/usuarios.controller';
import { PersonalController } from './controllers/personal.controller';
import { UsuariosService } from './services/usuarios.service';
import { PersonalService } from './services/personal.service';
import { UsuariosRepository } from './repositories/usuarios.repository';

/** Usuarios, validación del registro, asignación de roles y designación de personal (WI-U). */
@Module({
  imports: [ComunModule, AuthModule],
  controllers: [UsuariosController, PersonalController],
  providers: [UsuariosService, PersonalService, UsuariosRepository],
  exports: [UsuariosService],
})
export class UsuariosModule {}
