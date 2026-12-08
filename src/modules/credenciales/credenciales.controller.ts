import { Controller, Get, Param } from '@nestjs/common';
import { CredencialesService } from './credenciales.service';

@Controller({ path: 'profesionales/:profesionalId/credencial', version: '1' })
export class CredencialesController {
  constructor(private readonly credenciales: CredencialesService) {}

  @Get()
  emitir(): never {
    return this.credenciales.emitir();
  }
}

@Controller({ path: 'verificacion', version: '1' })
export class VerificacionController {
  constructor(private readonly credenciales: CredencialesService) {}

  @Get(':token')
  verificar(@Param('token') token: string): never {
    return this.credenciales.verificar(token);
  }
}
