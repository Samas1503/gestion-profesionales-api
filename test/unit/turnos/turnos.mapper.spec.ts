import {
  mapearPacienteProfesional,
  mapearTurnoAgenda,
} from '../../../src/modules/turnos/mappers/turnos.mapper';

describe('mappers de turnos', () => {
  it('mapearPacienteProfesional expone solo el resumen del contrato y descarta la clave de orden', () => {
    const dto = mapearPacienteProfesional({
      id: '50000000-0000-4000-8000-000000000001',
      nombreCompleto: 'Paciente Ejemplo',
      documentoTipo: 'DNI',
      documentoNumero: '30222001',
      telefonoContactoCargado: true,
      totalTurnos: 3,
      ultimoTurnoEn: '2026-01-05T12:00:00.000Z',
      proximoTurnoEn: '2026-01-12T12:00:00.000Z',
      orden: 'paciente ejemplo',
    });

    expect(dto).toEqual({
      id: '50000000-0000-4000-8000-000000000001',
      nombreCompleto: 'Paciente Ejemplo',
      documentoTipo: 'DNI',
      documentoNumero: '30222001',
      telefonoContactoCargado: true,
      totalTurnos: 3,
      ultimoTurnoEn: '2026-01-05T12:00:00.000Z',
      proximoTurnoEn: '2026-01-12T12:00:00.000Z',
    });
    expect(dto).not.toHaveProperty('orden');
    expect(dto).not.toHaveProperty('telefono');
  });

  it('mapearTurnoAgenda mantiene el paciente mínimo sin teléfono', () => {
    const dto = mapearTurnoAgenda({
      id: '40000000-0000-4000-8000-000000000001',
      inicio: '2026-01-12T12:00:00.000Z',
      fin: '2026-01-12T12:30:00.000Z',
      estado: 'nuevo',
      origen: 'admin',
      profesionalId: '30000000-0000-4000-8000-000000000001',
      paciente: {
        id: '50000000-0000-4000-8000-000000000001',
        nombreCompleto: null,
        documentoTipo: 'DNI',
        documentoNumero: '30222001',
      },
      telefonoContactoCargado: false,
      fueraDeHorario: true,
    });

    expect(Object.keys(dto).sort()).toEqual(
      [
        'id',
        'inicio',
        'fin',
        'estado',
        'origen',
        'profesionalId',
        'paciente',
        'telefonoContactoCargado',
        'fueraDeHorario',
      ].sort(),
    );
    expect(Object.keys(dto.paciente).sort()).toEqual(
      ['id', 'nombreCompleto', 'documentoTipo', 'documentoNumero'].sort(),
    );
    expect(dto).not.toHaveProperty('telefono');
    expect(dto.paciente).not.toHaveProperty('telefono');
  });
});
