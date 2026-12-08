import { tenantContext } from './tenant-context';

describe('tenantContext', () => {
  it('expone el tenant solo dentro del alcance de la request', () => {
    expect(tenantContext.get()).toBeUndefined();

    tenantContext.run({ tenantId: 'tenant-1', roles: ['secretaria'] }, () => {
      expect(tenantContext.requireTenantId()).toBe('tenant-1');
    });

    expect(() => tenantContext.requireTenantId()).toThrow(/tenant/);
  });
});
