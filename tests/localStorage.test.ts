import { describe, expect, it } from 'vitest';
import type { DayChange } from '../src/domain/replanning';
import type { IsoDate } from '../src/domain/schedule';
import { buildTripDocumentText, parseStoredTrip } from '../src/features/import';
import {
  createImportDraftStore,
  createTripRepository,
  EasyTravelDatabase,
} from '../src/infrastructure/storage';
import { lisbonText } from './fixtures/lisbonTrip';
import { loadV4Plan, loadV4RequestValue } from './fixtures/v4Fixture';

function createTestDatabase() {
  return new EasyTravelDatabase(`test-${crypto.randomUUID()}`);
}

function createRepository(options: { database?: EasyTravelDatabase } = {}) {
  return createTripRepository({
    database: options.database ?? createTestDatabase(),
    parseTrip: parseStoredTrip,
    createTripId: () => 'trip-1',
    now: () => new Date('2026-11-29T10:00:00Z'),
  });
}

describe('tickets on this device', () => {
  const ticket = {
    ticketId: 'ticket-1',
    reservationId: 'L11',
    name: 'jeronimos.pdf',
    sizeBytes: 8,
    addedAt: '2026-11-29T10:00:00.000Z',
  };
  const content = new TextEncoder().encode('%PDF-1.7');

  it('keeps each file with its trip until it is removed', async () => {
    const { tickets } = createRepository();
    await tickets.addTicket({ tripId: 'trip-1', ticket, content });
    expect(await tickets.listTickets('trip-1')).toEqual([ticket]);
    expect(await tickets.listTickets('trip-2')).toEqual([]);
    const reference = { tripId: 'trip-1', ticketId: 'ticket-1' };
    expect([...((await tickets.readTicketContent(reference)) ?? [])]).toEqual([...content]);

    await tickets.removeTicket(reference);
    expect(await tickets.listTickets('trip-1')).toEqual([]);
    expect(await tickets.readTicketContent(reference)).toBeUndefined();
  });

  it('deletes them with the trip, files included, and leaves other trips alone', async () => {
    const database = createTestDatabase();
    const repository = createRepository({ database });
    await repository.saveTrip(lisbonText);
    await repository.tickets.addTicket({ tripId: 'trip-1', ticket, content });
    const other = { ...ticket, ticketId: 'ticket-2' };
    await repository.tickets.addTicket({ tripId: 'trip-2', ticket: other, content });

    await repository.deleteTrip('trip-1');
    expect(await repository.tickets.listTickets('trip-1')).toEqual([]);
    expect(await repository.tickets.listTickets('trip-2')).toEqual([other]);
    expect(await database.ticketContents.count()).toBe(1);
  });
});

describe('trip repository on this device', () => {
  it('saves a valid trip and reads it back validated', async () => {
    const repository = createRepository();
    const saved = await repository.saveTrip(lisbonText);
    expect(saved.ok && saved.value.storage).toEqual({ kind: 'device' });
    const storedTrip = await repository.getTrip('trip-1');
    expect(storedTrip?.trip.overview.destination).toBe('Lisboa');
    expect(storedTrip?.sourceText).toBe(lisbonText);
    expect((await repository.listTrips()).trips).toHaveLength(1);
  });

  it('replaces what a trip is made of, keeping the choices made on it', async () => {
    const repository = createRepository();
    const withoutGuide = buildTripDocumentText({
      request: loadV4RequestValue(),
      plan: loadV4Plan(),
    });
    await repository.saveTrip(withoutGuide);
    await repository.selectMealOption({ tripId: 'trip-1', stopId: '2-1', restaurantId: 'R02' });
    const replaced = await repository.replaceTripSource({
      tripId: 'trip-1',
      sourceText: lisbonText,
    });
    expect(replaced.ok && replaced.value.trip.guideSections).toHaveLength(70);
    const storedTrip = await repository.getTrip('trip-1');
    expect(storedTrip?.sourceText).toBe(lisbonText);
    expect(storedTrip?.mealSelections).toEqual({ '2-1': 'R02' });
    expect(
      await repository.replaceTripSource({ tripId: 'trip-1', sourceText: 'no es un viaje' }),
    ).toEqual({ ok: false, error: 'invalidTrip' });
    expect(
      await repository.replaceTripSource({ tripId: 'missing', sourceText: lisbonText }),
    ).toEqual({ ok: false, error: 'notFound' });
  });

  it('refuses an invalid trip', async () => {
    const repository = createRepository();
    expect(await repository.saveTrip('no es una salida')).toEqual({
      ok: false,
      error: 'invalidTrip',
    });
  });

  it('remembers meal choices, reservations and visited stops', async () => {
    const repository = createRepository();
    await repository.saveTrip(lisbonText);
    await repository.selectMealOption({ tripId: 'trip-1', stopId: '2-12', restaurantId: 'R08' });
    await repository.setStopVisited({
      tripId: 'trip-1',
      stopIds: ['2-2', '2-3'],
      isVisited: true,
      visitedAt: '2026-12-12T10:00:00.000Z',
    });
    await repository.setStopVisited({
      tripId: 'trip-1',
      stopIds: ['2-4'],
      isVisited: true,
      visitedAt: '2026-12-12T11:00:00.000Z',
    });
    await repository.setStopVisited({ tripId: 'trip-1', stopIds: ['2-2'], isVisited: false });
    await repository.setBooking({
      tripId: 'trip-1',
      reservationId: 'L11',
      booking: { time: '14:00', note: 'Código ABC' },
    });
    await repository.setBooking({
      tripId: 'trip-1',
      reservationId: 'Otra',
      booking: { time: undefined, note: undefined },
    });
    await repository.setBooking({ tripId: 'trip-1', reservationId: 'Otra', booking: undefined });
    const storedTrip = await repository.getTrip('trip-1');
    expect(storedTrip?.mealSelections).toEqual({ '2-12': 'R08' });
    expect(storedTrip?.visitedStopIds).toEqual(['2-3', '2-4']);
    expect(storedTrip?.visitTimes).toEqual({
      '2-3': '2026-12-12T10:00:00.000Z',
      '2-4': '2026-12-12T11:00:00.000Z',
    });
    expect(storedTrip?.bookings).toEqual({ L11: { time: '14:00', note: 'Código ABC' } });
    await repository.selectMealOption({ tripId: 'missing', stopId: '2-12', restaurantId: 'R08' });
    await repository.setStopVisited({ tripId: 'missing', stopIds: ['2-2'], isVisited: true });
    await repository.setBooking({
      tripId: 'missing',
      reservationId: 'L11',
      booking: { time: undefined, note: undefined },
    });
    expect(await repository.getTrip('missing')).toBeUndefined();
  });

  it('reads records written by earlier versions of the app', async () => {
    const database = createTestDatabase();
    await database.trips.put({
      tripId: 'old',
      sourceText: lisbonText,
      mealSelections: {},
      savedAt: '',
    });
    const storedTrip = await createRepository({ database }).getTrip('old');
    expect(storedTrip?.visitedStopIds).toEqual([]);
    expect(storedTrip?.visitTimes).toEqual({});
    expect(storedTrip?.dayChanges).toEqual({});
    expect(storedTrip?.storage).toEqual({ kind: 'device' });
  });

  it('keeps the changes made to each day, undoes one and clears a day', async () => {
    const database = createTestDatabase();
    const repository = createRepository({ database });
    await repository.saveTrip(lisbonText);
    const date = '2026-12-13' as IsoDate;
    const change = (changeId: string, minutes: number): DayChange => ({
      changeId,
      createdAt: '2026-12-13T14:50:00Z',
      createdBy: undefined,
      adjustments: [{ kind: 'delay', stopId: '3-3', minutes }],
    });
    await repository.addDayChange({ tripId: 'trip-1', date, change: change('first', 10) });
    await repository.addDayChange({ tripId: 'trip-1', date, change: change('second', 15) });
    // Read again through a new repository, as after reopening the app.
    const reopened = createRepository({ database });
    expect((await reopened.getTrip('trip-1'))?.dayChanges).toEqual({
      [date]: [change('first', 10), change('second', 15)],
    });

    await repository.removeDayChange({ tripId: 'trip-1', date, changeId: 'second' });
    expect((await reopened.getTrip('trip-1'))?.dayChanges).toEqual({
      [date]: [change('first', 10)],
    });

    await repository.clearDayChanges({ tripId: 'trip-1', date });
    expect((await reopened.getTrip('trip-1'))?.dayChanges).toEqual({});
  });

  it('ignores rows that are corrupt or no longer validate, and deletes trips', async () => {
    const database = createTestDatabase();
    const repository = createRepository({ database });
    await database.trips.put({ tripId: 'broken', sourceText: 42 });
    await database.trips.put({
      tripId: 'stale',
      sourceText: 'texto',
      mealSelections: {},
      savedAt: '',
    });
    expect((await repository.listTrips()).trips).toEqual([]);
    await repository.saveTrip(lisbonText);
    await repository.deleteTrip('trip-1');
    expect((await repository.listTrips()).trips).toEqual([]);
  });

  it('lists a trip that no longer validates apart, with its data', async () => {
    const database = createTestDatabase();
    const repository = createRepository({ database });
    const brokenText = JSON.stringify({ ...JSON.parse(lisbonText), plan: {} });
    await repository.saveTrip(lisbonText);
    await database.trips.update('trip-1', { sourceText: brokenText });
    expect(await repository.listTrips()).toEqual({
      trips: [],
      unreadableTrips: [
        {
          tripId: 'trip-1',
          title: 'Lisboa',
          sourceText: brokenText,
          storage: { kind: 'device' },
        },
      ],
    });
  });

  it('keeps the trips that v1 kept in Google Sheets, as device trips', async () => {
    const database = createTestDatabase();
    await database.trips.put({
      tripId: 'sheet-trip',
      sourceText: lisbonText,
      mealSelections: { '2-12': 'R08' },
      savedAt: '2026-11-01T10:00:00Z',
      storage: {
        kind: 'googleSheet',
        spreadsheetId: 'sheet-trip',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-trip/edit',
        isShared: true,
      },
    });
    const storedTrip = await createRepository({ database }).getTrip('sheet-trip');
    expect(storedTrip?.storage).toEqual({ kind: 'device' });
    expect(storedTrip?.mealSelections).toEqual({ '2-12': 'R08' });
  });
});

describe('planner draft store', () => {
  it('keeps one draft and discards it', async () => {
    const store = createImportDraftStore(createTestDatabase());
    const draft = { step: 'form', form: { destination: 'Lisboa' }, answerText: '' };
    expect(await store.loadPlannerDraft()).toBeUndefined();
    await store.savePlannerDraft(draft);
    await store.savePlannerDraft({ ...draft, step: 'answer', answerText: '{}' });
    expect(await store.loadPlannerDraft()).toMatchObject({ step: 'answer', answerText: '{}' });
    await store.deletePlannerDraft();
    expect(await store.loadPlannerDraft()).toBeUndefined();
  });
});
