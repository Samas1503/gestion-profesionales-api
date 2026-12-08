import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES } from './roles';

describe('ROLES', () => {
  it('coincide con el CHECK de la migración inicial', () => {
    const sql = readFileSync(
      join(__dirname, '../../../supabase/migrations/20261208120000_init_multitenant.sql'),
      'utf8',
    );
    const check = sql.match(/rol text NOT NULL CHECK \(rol IN \(([^)]+)\)\)/);
    expect(check).not.toBeNull();
    const persisted = [...check![1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(persisted).toEqual([...ROLES]);
  });
});
