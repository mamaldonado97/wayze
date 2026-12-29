import { describe, expect, it } from 'vitest';
import { buildPreferencesSummary } from '../src/features/planner/model/preferencesSummary';
import { createEmptyTripForm } from '../src/features/planner/model/tripForm';

const tripDates = { startDate: '2026-12-11', endDate: '2026-12-13' };

describe('buildPreferencesSummary', () => {
  it('says what the section is for while nothing is filled in', () => {
    expect(buildPreferencesSummary(createEmptyTripForm())).toBe(
      'Imprescindibles, intereses, dieta, días de descanso…',
    );
  });

  it('names what is filled in, ignoring blank texts', () => {
    const values = {
      ...createEmptyTripForm(),
      ...tripDates,
      restDates: ['2026-12-11'],
      includesDayTrips: true,
      mustSee: 'Torre de Belém',
      avoid: '  ',
      diet: 'Sin gluten',
      ticketPolicy: 'Pagar siempre',
    };
    expect(buildPreferencesSummary(values)).toBe(
      '1 día sin actividades · Excursiones · Imprescindibles · Dieta · Entradas',
    );
  });

  it('does not count rest days left over from other dates', () => {
    const values = { ...createEmptyTripForm(), ...tripDates, restDates: ['2026-12-20'] };
    expect(buildPreferencesSummary(values)).toContain('Imprescindibles, intereses');
  });
});
