import { Controller, Get } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller({ path: 'auth/me', version: '1' })
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Get()
  ejecutar(): never {
    return this.service.ejecutar();
  }
}
