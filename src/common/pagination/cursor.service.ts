import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Configuracion } from '../../config/configuracion';
import { ErrorDeDominio } from '../errors/error-de-dominio';

function base64url(valor: string): string {
  return Buffer.from(valor).toString('base64url');
}

@Injectable()
export class CursorService {
  constructor(private readonly config: ConfigService) {}

  private secreto(): string {
    return (this.config.get<Configuracion>('configuracion') as Configuracion).cursorSecret;
  }

  private firma(payload: string): string {
    return createHmac('sha256', this.secreto()).update(payload).digest('base64url');
  }

  codificar(k: string, id: string): string {
    const payload = base64url(JSON.stringify({ k, id }));
    return `${payload}.${this.firma(payload)}`;
  }

  decodificar(cursor: string): { k: string; id: string } {
    const [payload, firma, extra] = cursor.split('.');
    const esperada = this.firma(payload ?? '');
    const firmaValida =
      !extra &&
      !!payload &&
      !!firma &&
      firma.length === esperada.length &&
      timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
    if (!firmaValida) throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Cursor inválido');
    try {
      const valor = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
        k?: unknown;
        id?: unknown;
      };
      if (typeof valor.k !== 'string' || typeof valor.id !== 'string')
        throw new Error('forma inválida');
      return { k: valor.k, id: valor.id };
    } catch {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Cursor inválido');
    }
  }
}
