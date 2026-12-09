import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES } from './roles';

describe('ROLES', () => {
  it('coincide con el CHECK vigente de membresias.rol (migración de roles finales)', () => {
    const sql = readFileSync(
      join(__dirname, '../../../supabase/migrations/20261209120010_roles_finales.sql'),
      'utf8',
    );
    const check = sql.match(/CHECK \(rol IN \(([^)]+)\)\)/);
    expect(check).not.toBeNull();
    const persisted = [...check![1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(persisted).toEqual([...ROLES]);
    expect(persisted).not.toContain('comision');
  });
});
