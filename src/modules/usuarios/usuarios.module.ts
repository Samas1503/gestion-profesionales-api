import { Module } from '@nestjs/common';
import { ComunModule } from '../../common/comun.module';
import { AuthModule } from '../auth/auth.module';
import { UsuariosController } from './controllers/usuarios.controller';
import { PersonalController } from './controllers/personal.controller';
import { UsuariosService } from './services/usuarios.service';
import { PersonalService } from './services/personal.service';
import { UsuariosRepository } from './repositories/usuarios.repository';
import { VinculacionGoogleController } from './controllers/vinculacion-google.controller';
import { VinculacionGoogleRepository } from './repositories/vinculacion-google.repository';
import { VinculacionGoogleService } from './services/vinculacion-google.service';

/** Usuarios, validación del registro, asignación de roles y designación de personal (WI-U). */
@Module({
  imports: [ComunModule, AuthModule],
  controllers: [UsuariosController, PersonalController, VinculacionGoogleController],
  providers: [
    UsuariosService,
    PersonalService,
    UsuariosRepository,
    VinculacionGoogleService,
    VinculacionGoogleRepository,
  ],
  exports: [UsuariosService],
})
export class UsuariosModule {}
