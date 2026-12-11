import type { Trip } from '../../src/domain/trip';
import { buildTripDocumentText, parseStoredTrip } from '../../src/features/import';
import { loadV4GuideEntries, loadV4Plan, loadV4RequestValue, type JsonObject } from './v4Fixture';

/** The Lisbon trip as the app saves it (`sourceText`): form, plan and guide. */
export const lisbonText = buildTripDocumentText({
  request: loadV4RequestValue(),
  plan: loadV4Plan(),
  guide: loadV4GuideEntries(),
});

const PASTEIS_ID = 'L12';

/** The Lisbon trip with a place closing early on the last day: Pastéis de Belém (15:35 to 16:10) at 16:20. */
export function buildLisbonTextWithEarlyClosing(
  placeId = PASTEIS_ID,
  hours = '08:00-16:20',
): string {
  const plan = loadV4Plan();
  const places = (plan.lugares as JsonObject[]).map((place) =>
    place.id === placeId
      ? {
          ...place,
          horario_dias_viaje: {
            ...(place.horario_dias_viaje as JsonObject),
            '2026-12-13': hours,
          },
        }
      : place,
  );
  return buildTripDocumentText({
    request: loadV4RequestValue(),
    plan: { ...plan, lugares: places },
    guide: loadV4GuideEntries(),
  });
}

/** The Lisbon trip, parsed. */
export function loadLisbonTrip(tripText: string = lisbonText): Trip {
  const trip = parseStoredTrip(tripText);
  if (trip === undefined) {
    throw new Error('The Lisbon fixture no longer validates');
  }
  return trip;
}

/** A moment given as Lisbon wall-clock time (Lisbon is UTC+0 in December). */
export function atLisbonTime(dateTime: string): Date {
  return new Date(`${dateTime}:00Z`);
}
