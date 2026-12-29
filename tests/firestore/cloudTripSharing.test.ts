import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, waitForPendingWrites, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseStoredTrip } from '../../src/features/import';
import {
  createCloudTripRepository,
  createCloudTripSharing,
  type AccountUser,
} from '../../src/infrastructure/firebase';
import { lisbonText } from '../fixtures/lisbonTrip';

const PROJECT_ID = 'demo-easytravel';
const NOW = new Date('2026-11-29T10:00:00Z');

function createUser(name: string, displayName?: string): AccountUser {
  return { uid: `uid-${name}`, email: `${name}@example.com`, displayName, photoUrl: undefined };
}

const ana = createUser('ana');
const luis = createUser('luis', 'Luis Pérez');
const marta = createUser('marta');

let testEnvironment: RulesTestEnvironment;

function servicesFor(user: AccountUser) {
  const firestore = testEnvironment
    .authenticatedContext(user.uid, { email: user.email, email_verified: true })
    .firestore() as unknown as Firestore;
  const writeErrors: unknown[] = [];
  return {
    firestore,
    writeErrors,
    trips: createCloudTripRepository({
      firestore,
      user,
      parseTrip: parseStoredTrip,
      now: () => NOW,
      onWriteError: (error) => writeErrors.push(error),
    }),
    sharing: createCloudTripSharing({ firestore, user, isOnline: () => true, now: () => NOW }),
  };
}

async function saveAnasTrip() {
  const owner = servicesFor(ana);
  const saved = await owner.trips.saveTrip(lisbonText);
  if (!saved.ok) {
    throw new Error(saved.error);
  }
  await waitForPendingWrites(owner.firestore);
  return { ...owner, tripId: saved.value.tripId };
}

function listedTripIds(user: AccountUser) {
  return servicesFor(user)
    .trips.listTrips()
    .then(({ trips }) => trips.map((storedTrip) => storedTrip.tripId));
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

describe('sharing account trips against firestore.rules', () => {
  it('shares by email: the trip appears in their list, and the owner can remove them', async () => {
    const owner = await saveAnasTrip();
    expect(
      await owner.sharing.addMember({
        tripId: owner.tripId,
        email: ' LUIS@example.com',
        role: 'reader',
      }),
    ).toEqual({ ok: true, value: undefined });
    expect(await listedTripIds(luis)).toEqual([owner.tripId]);
    expect(await owner.sharing.listMembers(owner.tripId)).toEqual({
      ok: true,
      value: [{ email: luis.email, displayName: undefined, role: 'reader' }],
    });

    expect(await owner.sharing.removeMember({ tripId: owner.tripId, email: luis.email })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await listedTripIds(luis)).toEqual([]);
  });

  it('changes someone’s role, or their email, keeping the trip shared once', async () => {
    const owner = await saveAnasTrip();
    await owner.sharing.addMember({ tripId: owner.tripId, email: luis.email, role: 'reader' });
    expect(
      await owner.sharing.updateMember({
        tripId: owner.tripId,
        email: luis.email,
        newEmail: luis.email,
        role: 'writer',
      }),
    ).toEqual({ ok: true, value: undefined });
    expect(
      await owner.sharing.updateMember({
        tripId: owner.tripId,
        email: luis.email,
        newEmail: 'Marta@example.com',
        role: 'writer',
      }),
    ).toEqual({ ok: true, value: undefined });
    expect(await owner.sharing.listMembers(owner.tripId)).toEqual({
      ok: true,
      value: [{ email: marta.email, displayName: undefined, role: 'writer' }],
    });
    expect(await listedTripIds(luis)).toEqual([]);
    expect(await listedTripIds(marta)).toEqual([owner.tripId]);

    // A member cannot change anyone else's access.
    await owner.sharing.addMember({ tripId: owner.tripId, email: luis.email, role: 'reader' });
    expect(
      await servicesFor(marta).sharing.updateMember({
        tripId: owner.tripId,
        email: luis.email,
        newEmail: luis.email,
        role: 'writer',
      }),
    ).toEqual({ ok: false, error: 'forbidden' });
  });

  it('refuses sharing by anyone but the owner', async () => {
    const owner = await saveAnasTrip();
    await owner.sharing.addMember({ tripId: owner.tripId, email: luis.email, role: 'writer' });
    const member = servicesFor(luis).sharing;
    expect(
      await member.addMember({ tripId: owner.tripId, email: marta.email, role: 'reader' }),
    ).toEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(await member.createShareLink({ tripId: owner.tripId, role: 'writer' })).toEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(
      await owner.sharing.addMember({ tripId: owner.tripId, email: ana.email, role: 'reader' }),
    ).toEqual({
      ok: false,
      error: 'ownEmail',
    });
  });

  it('lets someone join with a link, with its role and their name, until it is revoked', async () => {
    const owner = await saveAnasTrip();
    const created = await owner.sharing.createShareLink({ tripId: owner.tripId, role: 'writer' });
    if (!created.ok) {
      throw new Error(created.error);
    }
    expect(await owner.sharing.listShareLinks(owner.tripId)).toEqual({
      ok: true,
      value: [created.value],
    });
    expect(created.value.code.length).toBeGreaterThanOrEqual(20);

    expect(await servicesFor(luis).sharing.joinTrip(created.value.code)).toEqual({
      ok: true,
      value: owner.tripId,
    });
    expect(await servicesFor(luis).sharing.joinTrip(created.value.code)).toEqual({
      ok: true,
      value: owner.tripId,
    });
    expect(await owner.sharing.listMembers(owner.tripId)).toEqual({
      ok: true,
      value: [{ email: luis.email, displayName: 'Luis Pérez', role: 'writer' }],
    });
    expect(await owner.sharing.joinTrip(created.value.code)).toEqual({
      ok: true,
      value: owner.tripId,
    });

    await owner.sharing.revokeShareLink(created.value);
    expect(await owner.sharing.listShareLinks(owner.tripId)).toEqual({ ok: true, value: [] });
    expect(await servicesFor(marta).sharing.joinTrip(created.value.code)).toEqual({
      ok: false,
      error: 'linkNotFound',
    });
    expect(await listedTripIds(luis)).toEqual([owner.tripId]);
  });

  it('deletes members and links along with the trip', async () => {
    const owner = await saveAnasTrip();
    await owner.sharing.addMember({ tripId: owner.tripId, email: luis.email, role: 'reader' });
    await owner.sharing.createShareLink({ tripId: owner.tripId, role: 'reader' });

    await owner.trips.deleteTrip(owner.tripId);
    // Deleting first reads the members and links, so the batch is queued a moment later.
    await expect.poll(() => listedTripIds(ana)).toEqual([]);
    expect(owner.writeErrors).toEqual([]);
    expect(await listedTripIds(luis)).toEqual([]);
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const firestore = context.firestore() as unknown as Firestore;
      expect((await getDocs(collection(firestore, 'invites'))).size).toBe(0);
      expect((await getDocs(collection(firestore, 'trips', owner.tripId, 'members'))).size).toBe(0);
    });
  });

  it('does not try without a connection', async () => {
    const { firestore } = servicesFor(ana);
    const offline = createCloudTripSharing({ firestore, user: ana, isOnline: () => false });
    expect(await offline.listMembers('any')).toEqual({ ok: false, error: 'offline' });
    expect(await offline.joinTrip('any')).toEqual({ ok: false, error: 'offline' });
  });
});
