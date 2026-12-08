import { NotImplementedException } from '@nestjs/common';
import { UnconfiguredWhatsappProvider } from './whatsapp-provider';

describe('UnconfiguredWhatsappProvider', () => {
  it('no envía mensajes mientras no haya un proveedor configurado', async () => {
    const provider = new UnconfiguredWhatsappProvider();
    await expect(
      provider.send({ to: '+540000000000', template: 'recordatorio', variables: {} }),
    ).rejects.toBeInstanceOf(NotImplementedException);
  });
});
