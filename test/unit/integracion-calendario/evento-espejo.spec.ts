import {
  esperaReintentoMs,
  eventoEspejo,
} from '../../../src/modules/integracion-calendario/services/calendario-worker.service';
import { esperaRevocacionMs } from '../../../src/modules/integracion-calendario/services/revocacion-calendario.service';

/**
 * Unit §14: payload exacto del evento espejo (§9.2) y curvas de backoff
 * (§9.3.7: 1 min → ×2 → tope 15 min, máx. 6 intentos).
 */

describe('eventoEspejo — payload exacto (§9.2)', () => {
  it('contiene solo título Turno, inicio/fin con zona IANA, private y useDefault', () => {
    const e = eventoEspejo({
      inicio: '2027-01-10T14:00:00.000Z',
      fin: '2027-01-10T14:30:00.000Z',
      zonaHoraria: 'America/Argentina/Jujuy',
    });
    expect(e).toEqual({
      summary: 'Turno',
      start: { dateTime: '2027-01-10T14:00:00.000Z', timeZone: 'America/Argentina/Jujuy' },
      end: { dateTime: '2027-01-10T14:30:00.000Z', timeZone: 'America/Argentina/Jujuy' },
      visibility: 'private',
      reminders: { useDefault: true },
    });
    // Sin description, location, attendees ni extendedProperties (§9.2).
    expect(Object.keys(e).sort()).toEqual(['end', 'reminders', 'start', 'summary', 'visibility']);
  });
});

describe('backoff de reintentos (§9.3.7)', () => {
  it('1 min inicial, exponencial, tope de 15 min', () => {
    expect(esperaReintentoMs(1)).toBe(60_000);
    expect(esperaReintentoMs(2)).toBe(120_000);
    expect(esperaReintentoMs(3)).toBe(240_000);
    expect(esperaReintentoMs(4)).toBe(480_000);
    expect(esperaReintentoMs(5)).toBe(900_000);
    expect(esperaReintentoMs(6)).toBe(900_000);
    expect(esperaReintentoMs(10)).toBe(900_000);
  });

  it('la revocación usa la misma curva acotada', () => {
    expect(esperaRevocacionMs(1)).toBe(60_000);
    expect(esperaRevocacionMs(5)).toBe(900_000);
  });
});
