import { Trx } from '../../../src/database/db-driver';
import { CredencialesRepository } from '../../../src/modules/credenciales/repositories/credenciales.repository';

const TENANT_ID = '10000000-0000-4000-8000-000000000001';
const PROFESIONAL_ID = '31000000-0000-4000-8000-000000000001';

describe('CredencialesRepository.listarResumen', () => {
  it('consulta una fila por profesional con LEFT JOIN vigente y nunca toca datos personales', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        profesional_id: PROFESIONAL_ID,
        nombre_completo: 'Ana Ejemplo',
        matricula: 'MP-0001',
        foto_url: null,
        estado_habilitacion: 'habilitado',
        token_verificacion: null,
        emitida_en: null,
      },
    ]);
    const trx = { query } as unknown as Trx;
    const repo = new CredencialesRepository();

    const filas = await repo.listarResumen(trx, {
      tenantId: TENANT_ID,
      q: 'an',
      conCredencial: false,
      cursor: { k: 'Ana Ejemplo', id: PROFESIONAL_ID },
      limite: 50,
    });

    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('from profesionales p');
    expect(sql).toContain('left join credenciales c');
    expect(sql).toContain('c.revocada_en is null');
    expect(sql).toContain('c.eliminado_en is null');
    expect(sql).toContain('order by p.nombre_completo, p.id');
    expect(sql).not.toContain('profesionales_datos_personales');
    expect(sql).not.toContain('dni');
    expect(params).toEqual([TENANT_ID, false, 'an', 'Ana Ejemplo', PROFESIONAL_ID, 51]);
    expect(filas).toEqual([
      {
        profesionalId: PROFESIONAL_ID,
        nombreCompleto: 'Ana Ejemplo',
        matricula: 'MP-0001',
        fotoUrl: null,
        estadoHabilitacion: 'habilitado',
        tokenVerificacion: null,
        emitidaEn: null,
      },
    ]);
  });

  it('convierte emitida_en de la base a Date cuando hay credencial vigente', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        profesional_id: PROFESIONAL_ID,
        nombre_completo: 'Ana Ejemplo',
        matricula: 'MP-0001',
        foto_url: 'http://localhost:3000/fotos/ana-ejemplo.jpg',
        estado_habilitacion: 'pendiente',
        token_verificacion: 't'.repeat(43),
        emitida_en: '2026-01-02T03:04:05.000Z',
      },
    ]);
    const trx = { query } as unknown as Trx;

    const filas = await new CredencialesRepository().listarResumen(trx, {
      tenantId: TENANT_ID,
      cursor: null,
      limite: 100,
    });

    expect(filas[0].emitidaEn).toEqual(new Date('2026-01-02T03:04:05.000Z'));
    expect(filas[0].tokenVerificacion).toBe('t'.repeat(43));
    expect(query.mock.calls[0]?.[1]).toEqual([TENANT_ID, null, null, null, null, 101]);
  });
});
