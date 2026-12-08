import { Injectable, NotImplementedException } from '@nestjs/common';

export type EmailOutbound = {
  to: string;
  subject: string;
  text: string;
};

export interface EmailProvider {
  readonly name: 'resend' | 'brevo' | 'stub';
  send(message: EmailOutbound): Promise<{ providerMessageId: string }>;
}

@Injectable()
export class UnconfiguredEmailProvider implements EmailProvider {
  readonly name = 'stub' as const;

  send(_message: EmailOutbound): Promise<{ providerMessageId: string }> {
    return Promise.reject(new NotImplementedException('TODO(etapa-2): configurar Resend o Brevo'));
  }
}
