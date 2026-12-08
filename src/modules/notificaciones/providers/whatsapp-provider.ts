import { Injectable, NotImplementedException } from '@nestjs/common';

export type WhatsappOutbound = {
  to: string;
  template: string;
  variables: Record<string, string>;
};

/**
 * Contrato del canal de WhatsApp. Las implementaciones previstas son
 * Twilio y Meta Cloud API. El esqueleto no habla con ningún proveedor.
 */
export interface WhatsappProvider {
  readonly name: 'twilio' | 'meta' | 'stub';
  send(message: WhatsappOutbound): Promise<{ providerMessageId: string }>;
}

@Injectable()
export class UnconfiguredWhatsappProvider implements WhatsappProvider {
  readonly name = 'stub' as const;

  send(_message: WhatsappOutbound): Promise<{ providerMessageId: string }> {
    return Promise.reject(
      new NotImplementedException('TODO(etapa-2): configurar Twilio o Meta Cloud API'),
    );
  }
}
