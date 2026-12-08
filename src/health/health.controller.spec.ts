import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('responde ok sin depender de la base', () => {
    const controller = new HealthController();
    expect(controller.getHealth()).toEqual({
      status: 'ok',
      service: 'gestion-profesionales-api',
    });
  });
});
