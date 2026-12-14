import { describe, expect, it } from 'vitest';
import { buildBookingPreviewView } from '../src/features/itinerary/model/bookingPreviewView';
import { buildLisbonTextWithEarlyClosing, loadLisbonTrip } from './fixtures/lisbonTrip';

const JERONIMOS_RESERVATION_ID = 'L11';

function findJeronimosRow(time: string, savedTime: string | undefined) {
  return buildBookingPreviewView({
    plannedTrip: loadLisbonTrip(),
    tripId: 'trip',
    decisions: {
      mealSelections: {},
      bookings:
        savedTime === undefined
          ? {}
          : { [JERONIMOS_RESERVATION_ID]: { time: savedTime, note: undefined } },
      dayChanges: {},
    },
    reservationId: JERONIMOS_RESERVATION_ID,
    time,
    note: undefined,
  })?.rows.find((row) => row.kind === 'stop' && row.title === 'Mosteiro dos Jerónimos');
}

describe('buildBookingPreviewView', () => {
  it('measures the new time against the plan, not against the booking already saved', () => {
    // Planned at 14:00 and already booked at 14:30: the preview of 14:30 still shows the move.
    expect(findJeronimosRow('14:30', '14:30')).toMatchObject({
      time: '14:30',
      previousTime: '14:00',
    });
    expect(findJeronimosRow('14:30', undefined)).toEqual(findJeronimosRow('14:30', '14:30'));
  });

  it('moves nothing when the booking keeps the planned time', () => {
    expect(findJeronimosRow('14:00', undefined)).toMatchObject({ previousTime: undefined });
  });

  describe('with a visit the new time leaves closed', () => {
    const PASTEIS = 'Pastéis de Belém';
    const TORRE = 'Torre de Belém (exterior)';

    function preview(removedStopIds: readonly string[]) {
      const view = buildBookingPreviewView({
        plannedTrip: loadLisbonTrip(buildLisbonTextWithEarlyClosing()),
        tripId: 'trip',
        decisions: { mealSelections: {}, bookings: {}, dayChanges: {} },
        reservationId: JERONIMOS_RESERVATION_ID,
        time: '14:30',
        note: undefined,
        removedStopIds,
      });
      const findRow = (title: string) =>
        view?.rows.find((row) => row.kind === 'stop' && row.title === title);
      return { view, findRow };
    }

    it('offers to take it off the day, and takes it off', () => {
      const closedRow = preview([]).findRow(PASTEIS);
      const stopId = closedRow?.key ?? '';
      expect(closedRow).toMatchObject({
        warnings: [
          {
            text: `${PASTEIS} estará cerrado a la nueva hora.`,
            removableStop: { stopId, title: PASTEIS },
          },
        ],
      });

      const { view, findRow } = preview([stopId]);
      expect(findRow(PASTEIS)).toBeUndefined();
      expect(view?.removedStops).toEqual([{ stopId, title: PASTEIS }]);
      // What follows is back at its planned time (the walk from the Padrão, 17 min by the rule).
      expect(findRow(TORRE)).toMatchObject({ time: '17:02', previousTime: undefined });
    });
  });

  it('has nothing to show for a reservation that is not on the itinerary', () => {
    expect(
      buildBookingPreviewView({
        plannedTrip: loadLisbonTrip(),
        tripId: 'trip',
        decisions: { mealSelections: {}, bookings: {}, dayChanges: {} },
        reservationId: 'unknown',
        time: '10:00',
        note: undefined,
      }),
    ).toBeUndefined();
  });
});
