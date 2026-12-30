import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  disableNetwork,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { IsoDate } from '../../src/domain/schedule';
import { MAXIMUM_TICKET_BYTES, type StoredTrip, type TripRepository } from '../../src/domain/trip';
import { buildTripDocumentText, parseStoredTrip } from '../../src/features/import';
import { createCloudTripRepository, type AccountUser } from '../../src/infrastructure/firebase';
import { lisbonText } from '../fixtures/lisbonTrip';
import { loadV4Plan, loadV4RequestValue } from '../fixtures/v4Fixture';

const PROJECT_ID = 'demo-easytravel';
const NOW = new Date('2026-11-29T10:00:00Z');

const ana: AccountUser = {
  uid: 'uid-ana',
  email: 'ana@example.com',
  displayName: undefined,
  photoUrl: undefined,
};
const luis: AccountUser = {
  uid: 'uid-luis',
  email: 'luis@example.com',
  displayName: undefined,
  photoUrl: undefined,
};

let testEnvironment: RulesTestEnvironment;

function firestoreFor(user: AccountUser): Firestore {
  return testEnvironment
    .authenticatedContext(user.uid, { email: user.email, email_verified: true })
    .firestore() as unknown as Firestore;
}

function repositoryFor(
  user: AccountUser,
  options: { readonly uploadTimeoutMilliseconds?: number } = {},
): {
  repository: TripRepository;
  firestore: Firestore;
  errors: unknown[];
} {
  const firestore = firestoreFor(user);
  const errors: unknown[] = [];
  const repository = createCloudTripRepository({
    firestore,
    user,
    parseTrip: parseStoredTrip,
    now: () => NOW,
    onWriteError: (error) => errors.push(error),
    isOnline: () => true,
    ...options,
  });
  return { repository, firestore, errors };
}

async function saveAnasTrip() {
  const owner = repositoryFor(ana);
  const saved = await owner.repository.saveTrip(lisbonText);
  if (!saved.ok) {
    throw new Error(saved.error);
  }
  await waitForPendingWrites(owner.firestore);
  return { ...owner, tripId: saved.value.tripId };
}

async function shareWith(tripId: string, member: AccountUser, role: 'reader' | 'writer') {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore() as unknown as Firestore;
    await setDoc(doc(firestore, 'trips', tripId, 'members', member.email), {
      email: member.email,
      role,
      tripId,
      addedBy: ana.email,
      createdAt: NOW.toISOString(),
    });
  });
}

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
});

afterAll(async () => {
  await testEnvironment.cleanup();
});

describe('the account trip repository against firestore.rules', () => {
  it('saves a trip that only its owner lists', async () => {
    const { repository, tripId, errors } = await saveAnasTrip();
    const { trips } = await repository.listTrips();
    expect(trips.map((storedTrip) => storedTrip.tripId)).toEqual([tripId]);
    expect(trips[0]?.storage).toEqual({ kind: 'cloud', role: 'owner', ownerEmail: ana.email });
    expect(errors).toEqual([]);

    expect((await repositoryFor(luis).repository.listTrips()).trips).toEqual([]);
    expect(await repositoryFor(luis).repository.getTrip(tripId)).toBeUndefined();
  });

  it('lets only the owner replace what the trip is made of', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'writer');
    const writer = repositoryFor(luis);
    expect(
      await writer.repository.replaceTripSource({ tripId: owner.tripId, sourceText: lisbonText }),
    ).toEqual({ ok: false, error: 'notAllowed' });

    const withoutGuide = buildTripDocumentText({
      request: loadV4RequestValue(),
      plan: loadV4Plan(),
    });
    const replaced = await owner.repository.replaceTripSource({
      tripId: owner.tripId,
      sourceText: withoutGuide,
    });
    expect(replaced.ok && replaced.value.trip.guideSections).toEqual([]);
    await waitForPendingWrites(owner.firestore);
    expect(owner.errors).toEqual([]);
    expect((await writer.repository.getTrip(owner.tripId))?.sourceText).toBe(withoutGuide);
  });

  it('keeps meal choices shared and visited stops private', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'writer');
    const member = repositoryFor(luis);

    await member.repository.selectMealOption({
      tripId: owner.tripId,
      stopId: '2-1',
      restaurantId: 'R02',
    });
    await member.repository.setStopVisited({
      tripId: owner.tripId,
      stopIds: ['2-1', '2-2'],
      isVisited: true,
      visitedAt: '2026-12-12T10:00:00.000Z',
    });
    await member.repository.setStopVisited({
      tripId: owner.tripId,
      stopIds: ['2-2'],
      isVisited: false,
    });
    await waitForPendingWrites(member.firestore);
    expect(member.errors).toEqual([]);

    await member.repository.setBooking({
      tripId: owner.tripId,
      reservationId: 'L11',
      booking: { time: '14:00', note: undefined },
    });
    // A notice that names no place is identified by its text, dots and all.
    await member.repository.setBooking({
      tripId: owner.tripId,
      reservationId: 'Reserva la cena. Sábado',
      booking: { time: undefined, note: 'Mesa para 2' },
    });
    await waitForPendingWrites(member.firestore);
    expect(member.errors).toEqual([]);

    const seenByLuis = await member.repository.getTrip(owner.tripId);
    expect(seenByLuis?.storage).toMatchObject({ role: 'writer', ownerEmail: ana.email });
    expect(seenByLuis?.visitedStopIds).toEqual(['2-1']);
    expect(seenByLuis?.visitTimes).toEqual({ '2-1': '2026-12-12T10:00:00.000Z' });
    expect(
      (await member.repository.listTrips()).trips.map((storedTrip) => storedTrip.tripId),
    ).toEqual([owner.tripId]);

    const seenByAna = await repositoryFor(ana).repository.getTrip(owner.tripId);
    expect(seenByAna?.mealSelections).toEqual({ '2-1': 'R02' });
    expect(seenByAna?.visitedStopIds).toEqual([]);
    expect(seenByAna?.visitTimes).toEqual({});
    expect(seenByAna?.bookings).toEqual({
      L11: { time: '14:00', note: undefined },
      'Reserva la cena. Sábado': { time: undefined, note: 'Mesa para 2' },
    });

    await member.repository.setBooking({
      tripId: owner.tripId,
      reservationId: 'L11',
      booking: undefined,
    });
    await waitForPendingWrites(member.firestore);
    expect((await repositoryFor(ana).repository.getTrip(owner.tripId))?.bookings).toEqual({
      'Reserva la cena. Sábado': { time: undefined, note: 'Mesa para 2' },
    });
  });

  it('shares day changes, keeps those made at the same time and undoes one', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'writer');
    const member = repositoryFor(luis);
    const date = '2026-12-13' as IsoDate;
    const delay = {
      changeId: 'delay',
      createdAt: NOW.toISOString(),
      createdBy: undefined,
      adjustments: [{ kind: 'delay', stopId: '3-3', minutes: 25 }] as const,
    };
    const recovery = {
      changeId: 'recovery',
      createdAt: NOW.toISOString(),
      createdBy: undefined,
      adjustments: [
        { kind: 'stopMode', stopId: '3-6', mode: 'passingBy' },
        { kind: 'stopMode', stopId: '3-7', mode: 'skipped' },
      ] as const,
    };

    // Each person writes only their own change: the other one is kept, in the order they arrive.
    await member.repository.addDayChange({ tripId: owner.tripId, date, change: delay });
    await waitForPendingWrites(member.firestore);
    await owner.repository.addDayChange({ tripId: owner.tripId, date, change: recovery });
    await waitForPendingWrites(owner.firestore);
    expect([...member.errors, ...owner.errors]).toEqual([]);
    expect((await owner.repository.getTrip(owner.tripId))?.dayChanges).toEqual({
      [date]: [
        { ...delay, createdBy: luis.email },
        { ...recovery, createdBy: ana.email },
      ],
    });

    await member.repository.removeDayChange({ tripId: owner.tripId, date, changeId: 'recovery' });
    await waitForPendingWrites(member.firestore);
    await expect
      .poll(async () => (await owner.repository.getTrip(owner.tripId))?.dayChanges[date])
      .toEqual([{ ...delay, createdBy: luis.email }]);

    await owner.repository.clearDayChanges({ tripId: owner.tripId, date });
    await waitForPendingWrites(owner.firestore);
    expect((await member.repository.getTrip(owner.tripId))?.dayChanges).toEqual({});
  });

  it('does not let a reader adjust the days', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'reader');
    const reader = repositoryFor(luis);
    await reader.repository.addDayChange({
      tripId: owner.tripId,
      date: '2026-12-13' as IsoDate,
      change: {
        changeId: 'delay',
        createdAt: NOW.toISOString(),
        createdBy: undefined,
        adjustments: [],
      },
    });
    await expect.poll(() => reader.errors.length).toBe(1);
  });

  it('does not let a reader choose meals', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'reader');
    const reader = repositoryFor(luis);
    await reader.repository.selectMealOption({
      tripId: owner.tripId,
      stopId: '2-1',
      restaurantId: 'R02',
    });
    await expect(waitForPendingWrites(reader.firestore)).resolves.toBeUndefined();
    await expect.poll(() => reader.errors.length).toBe(1);
  });

  it('lets a member leave the trip and its owner delete it', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'reader');
    const member = repositoryFor(luis);

    await member.repository.deleteTrip(owner.tripId);
    await waitForPendingWrites(member.firestore);
    expect((await member.repository.listTrips()).trips).toEqual([]);
    expect(await owner.repository.getTrip(owner.tripId)).toBeDefined();

    await owner.repository.deleteTrip(owner.tripId);
    await waitForPendingWrites(owner.firestore);
    expect((await owner.repository.listTrips()).trips).toEqual([]);
    expect(owner.errors).toEqual([]);
  });

  describe('tickets', () => {
    // Large enough to need several documents.
    const content = Uint8Array.from({ length: 2_000_000 }, (_, index) => index % 251);
    const ticket = {
      ticketId: 'ticket-1',
      reservationId: 'L11',
      name: 'jeronimos.pdf',
      sizeBytes: content.byteLength,
      addedAt: NOW.toISOString(),
    };

    async function countTicketDocuments(tripId: string): Promise<number> {
      let count = 0;
      await testEnvironment.withSecurityRulesDisabled(async (context) => {
        const firestore = context.firestore() as unknown as Firestore;
        const tickets = await getDocs(collection(firestore, 'trips', tripId, 'tickets'));
        const chunks = await getDocs(collectionGroup(firestore, 'chunks'));
        count = tickets.size + chunks.size;
      });
      return count;
    }

    it('reach everyone on the trip whole, and leave nothing behind when removed', async () => {
      const owner = await saveAnasTrip();
      const { tripId } = owner;
      await shareWith(tripId, luis, 'writer');
      await owner.repository.tickets.addTicket({ tripId, ticket, content });
      await waitForPendingWrites(owner.firestore);

      const writer = repositoryFor(luis);
      expect(await writer.repository.tickets.listTickets(tripId)).toEqual([ticket]);
      const reference = { tripId, ticketId: ticket.ticketId };
      const downloaded = await writer.repository.tickets.readTicketContent(reference);
      expect(Buffer.from(downloaded ?? []).equals(Buffer.from(content))).toBe(true);
      expect(await countTicketDocuments(tripId)).toBe(4);

      await writer.repository.tickets.removeTicket(reference);
      await waitForPendingWrites(writer.firestore);
      expect(await countTicketDocuments(tripId)).toBe(0);
      expect([...owner.errors, ...writer.errors]).toEqual([]);
    });

    it('accepts a file of the largest size', async () => {
      const { repository, firestore, errors, tripId } = await saveAnasTrip();
      const largest = new Uint8Array(MAXIMUM_TICKET_BYTES);
      await repository.tickets.addTicket({
        tripId,
        ticket: { ...ticket, sizeBytes: largest.byteLength },
        content: largest,
      });
      await waitForPendingWrites(firestore);
      expect(errors).toEqual([]);
      expect(await countTicketDocuments(tripId)).toBe(7);
    });

    it('cannot be added by a reader, who is told', async () => {
      const owner = await saveAnasTrip();
      await shareWith(owner.tripId, luis, 'reader');
      const reader = repositoryFor(luis);
      await reader.repository.tickets.addTicket({ tripId: owner.tripId, ticket, content });
      await expect.poll(() => reader.errors.length).toBe(1);
      expect(await countTicketDocuments(owner.tripId)).toBe(0);
    });

    it('are deleted with the trip', async () => {
      const { repository, firestore, errors, tripId } = await saveAnasTrip();
      await repository.tickets.addTicket({ tripId, ticket, content });
      await repository.deleteTrip(tripId);
      await expect.poll(() => countTicketDocuments(tripId)).toBe(0);
      await waitForPendingWrites(firestore);
      expect(errors).toEqual([]);
    });
  });

  it('lists a trip that no longer validates, and lets its owner delete it', async () => {
    const owner = await saveAnasTrip();
    await updateDoc(doc(owner.firestore, 'trips', owner.tripId), { sourceText: '{}' });
    expect(await owner.repository.listTrips()).toEqual({
      trips: [],
      unreadableTrips: [
        {
          tripId: owner.tripId,
          title: 'Lisboa',
          sourceText: '{}',
          storage: { kind: 'cloud', role: 'owner', ownerEmail: ana.email },
        },
      ],
    });
    await owner.repository.deleteTrip(owner.tripId);
    await waitForPendingWrites(owner.firestore);
    expect(await owner.repository.listTrips()).toEqual({ trips: [], unreadableTrips: [] });
    expect(owner.errors).toEqual([]);
  });

  describe('uploading a trip of this device', () => {
    const date = '2026-12-13' as IsoDate;

    function deviceTrip(): StoredTrip {
      const trip = parseStoredTrip(lisbonText);
      if (trip === undefined) {
        throw new Error('The Lisbon fixture no longer validates');
      }
      return {
        tripId: 'device-trip',
        trip,
        sourceText: lisbonText,
        mealSelections: { '2-1': 'R02' },
        bookings: { L11: { time: '14:00', note: undefined } },
        dayChanges: {
          [date]: [
            {
              changeId: 'delay',
              createdAt: NOW.toISOString(),
              createdBy: undefined,
              adjustments: [{ kind: 'delay', stopId: '3-3', minutes: 25 }],
            },
          ],
        },
        visitedStopIds: ['2-1'],
        visitTimes: { '2-1': NOW.toISOString() },
        savedAt: NOW.toISOString(),
        storage: { kind: 'device' },
      };
    }

    it('copies everything chosen on it, once the server accepts it', async () => {
      const { repository } = repositoryFor(ana);
      expect(await repository.uploadTrip?.(deviceTrip(), [])).toEqual({
        ok: true,
        value: undefined,
      });
      const uploaded = await repositoryFor(ana).repository.getTrip('device-trip');
      expect(uploaded).toMatchObject({
        mealSelections: { '2-1': 'R02' },
        bookings: { L11: { time: '14:00' } },
        visitedStopIds: ['2-1'],
        visitTimes: { '2-1': NOW.toISOString() },
        storage: { kind: 'cloud', role: 'owner' },
      });
      expect(uploaded?.dayChanges[date]).toMatchObject([
        { changeId: 'delay', createdBy: ana.email },
      ]);
    });

    it('takes its tickets along, once each if repeated', async () => {
      const { repository } = repositoryFor(ana);
      const content = new TextEncoder().encode('%PDF-1.7');
      const ticket = {
        ticketId: 'ticket-1',
        reservationId: 'L11',
        name: 'jeronimos.pdf',
        sizeBytes: content.byteLength,
        addedAt: NOW.toISOString(),
      };
      expect((await repository.uploadTrip?.(deviceTrip(), [{ ticket, content }]))?.ok).toBe(true);
      expect((await repository.uploadTrip?.(deviceTrip(), [{ ticket, content }]))?.ok).toBe(true);
      const { tickets } = repositoryFor(ana).repository;
      expect(await tickets.listTickets('device-trip')).toEqual([ticket]);
      expect(
        await tickets.readTicketContent({ tripId: 'device-trip', ticketId: 'ticket-1' }),
      ).toEqual(content);
    });

    it('keeps what changed in the account since, and makes no second copy, if repeated', async () => {
      const { repository, firestore } = repositoryFor(ana);
      await repository.uploadTrip?.(deviceTrip(), []);
      await repository.selectMealOption({
        tripId: 'device-trip',
        stopId: '2-1',
        restaurantId: 'R03',
      });
      await waitForPendingWrites(firestore);
      expect((await repository.uploadTrip?.(deviceTrip(), []))?.ok).toBe(true);
      const { trips } = await repository.listTrips();
      expect(trips.map((trip) => trip.mealSelections)).toEqual([{ '2-1': 'R03' }]);
    });

    it('fails when the server refuses it', async () => {
      await repositoryFor(ana).repository.uploadTrip?.(deviceTrip(), []);
      // The id belongs to someone else's trip.
      expect(await repositoryFor(luis).repository.uploadTrip?.(deviceTrip(), [])).toEqual({
        ok: false,
        error: 'rejected',
      });
    });

    it('fails instead of waiting for ever without a connection', async () => {
      const { repository, firestore } = repositoryFor(ana, { uploadTimeoutMilliseconds: 200 });
      await disableNetwork(firestore);
      expect(await repository.uploadTrip?.(deviceTrip(), [])).toEqual({
        ok: false,
        error: 'offline',
      });
    });
  });

  it('tells an open trip about changes made by someone else', async () => {
    const owner = await saveAnasTrip();
    await shareWith(owner.tripId, luis, 'writer');
    const received: (string | undefined)[] = [];
    const stop = owner.repository.subscribeToTrip?.(owner.tripId, (storedTrip) => {
      received.push(storedTrip?.mealSelections['2-1']);
    });

    await repositoryFor(luis).repository.selectMealOption({
      tripId: owner.tripId,
      stopId: '2-1',
      restaurantId: 'R03',
    });
    await expect.poll(() => received.at(-1)).toBe('R03');
    stop?.();
  });
});
