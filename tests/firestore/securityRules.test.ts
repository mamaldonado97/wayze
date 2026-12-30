import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Bytes,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-easytravel';
const TRIP_ID = 'trip-lisboa';
const OTHER_TRIP_ID = 'trip-oporto';
const INVITE_CODE = 'invite-code-0123456789abcdef';

interface TestUser {
  readonly uid: string;
  readonly email: string;
  readonly isEmailVerified?: boolean;
}

const ana: TestUser = { uid: 'uid-ana', email: 'ana@example.com' };
const luis: TestUser = { uid: 'uid-luis', email: 'luis@example.com' };
const marta: TestUser = { uid: 'uid-marta', email: 'marta@example.com' };
const pablo: TestUser = { uid: 'uid-pablo', email: 'pablo@example.com' };
const unverified: TestUser = {
  uid: 'uid-unverified',
  email: 'pablo@example.com',
  isEmailVerified: false,
};

let testEnvironment: RulesTestEnvironment;

function databaseFor(user: TestUser): Firestore {
  return testEnvironment
    .authenticatedContext(user.uid, {
      email: user.email,
      email_verified: user.isEmailVerified ?? true,
    })
    .firestore() as unknown as Firestore;
}

function anonymousDatabase(): Firestore {
  return testEnvironment.unauthenticatedContext().firestore() as unknown as Firestore;
}

function tripData(owner: TestUser, overrides: Record<string, unknown> = {}) {
  return {
    ownerId: owner.uid,
    ownerEmail: owner.email,
    title: 'Lisboa',
    destination: 'Lisboa',
    startDate: '2026-12-11',
    endDate: '2026-12-13',
    schemaVersion: '3',
    sourceText: '===INICIO_SALIDA v3===',
    mealSelections: {},
    createdAt: '2026-11-29T10:00:00Z',
    updatedAt: '2026-11-29T10:00:00Z',
    ...overrides,
  };
}

function memberData(email: string, role: 'reader' | 'writer', tripId = TRIP_ID) {
  return { email, role, tripId, addedBy: ana.uid, createdAt: '2026-11-29T10:00:00Z' };
}

/** Ana owns the Lisbon trip, shared with Luis (writer) and Marta (reader); Pablo owns Oporto. */
async function seedTrips(): Promise<void> {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore() as unknown as Firestore;
    await setDoc(doc(database, 'trips', TRIP_ID), tripData(ana));
    await setDoc(doc(database, 'trips', OTHER_TRIP_ID), tripData(pablo, { title: 'Oporto' }));
    await setDoc(
      doc(database, 'trips', TRIP_ID, 'members', luis.email),
      memberData(luis.email, 'writer'),
    );
    await setDoc(
      doc(database, 'trips', TRIP_ID, 'members', marta.email),
      memberData(marta.email, 'reader'),
    );
    await setDoc(doc(database, 'trips', TRIP_ID, 'userState', luis.uid), {
      visitedStopIds: ['2-1'],
    });
    await setDoc(doc(database, 'invites', INVITE_CODE), {
      tripId: TRIP_ID,
      role: 'reader',
      createdBy: ana.uid,
      createdAt: '2026-11-29T10:00:00Z',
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
  await seedTrips();
});

afterAll(async () => {
  await testEnvironment.cleanup();
});

describe('creating trips', () => {
  it('lets a signed-in user create a trip they own', async () => {
    await assertSucceeds(setDoc(doc(databaseFor(luis), 'trips', 'new-trip'), tripData(luis)));
  });

  it('refuses a trip owned by someone else, or with another email', async () => {
    await assertFails(setDoc(doc(databaseFor(luis), 'trips', 'new-trip'), tripData(ana)));
    await assertFails(
      setDoc(
        doc(databaseFor(luis), 'trips', 'new-trip'),
        tripData(luis, { ownerEmail: ana.email }),
      ),
    );
  });

  it('refuses trips with unexpected or missing fields, and anonymous users', async () => {
    await assertFails(
      setDoc(doc(databaseFor(luis), 'trips', 'new-trip'), tripData(luis, { isAdmin: true })),
    );
    const withoutText: Record<string, unknown> = { ...tripData(luis) };
    delete withoutText['sourceText'];
    await assertFails(setDoc(doc(databaseFor(luis), 'trips', 'new-trip'), withoutText));
    await assertFails(setDoc(doc(anonymousDatabase(), 'trips', 'new-trip'), tripData(luis)));
  });
});

describe('reading trips: trips never mix between people', () => {
  it('lets the owner and the people it is shared with read it', async () => {
    await assertSucceeds(getDoc(doc(databaseFor(ana), 'trips', TRIP_ID)));
    await assertSucceeds(getDoc(doc(databaseFor(luis), 'trips', TRIP_ID)));
    await assertSucceeds(getDoc(doc(databaseFor(marta), 'trips', TRIP_ID)));
  });

  it('hides it from everyone else', async () => {
    await assertFails(getDoc(doc(databaseFor(pablo), 'trips', TRIP_ID)));
    await assertFails(getDoc(doc(databaseFor(ana), 'trips', OTHER_TRIP_ID)));
    await assertFails(getDoc(doc(anonymousDatabase(), 'trips', TRIP_ID)));
  });

  it('only lists your own trips', async () => {
    const database = databaseFor(ana);
    await assertSucceeds(
      getDocs(query(collection(database, 'trips'), where('ownerId', '==', ana.uid))),
    );
    await assertFails(getDocs(collection(database, 'trips')));
    await assertFails(
      getDocs(query(collection(database, 'trips'), where('ownerId', '==', pablo.uid))),
    );
  });

  it('finds the trips shared with you, and only yours', async () => {
    await assertSucceeds(
      getDocs(
        query(collectionGroup(databaseFor(luis), 'members'), where('email', '==', luis.email)),
      ),
    );
    await assertFails(
      getDocs(
        query(collectionGroup(databaseFor(pablo), 'members'), where('email', '==', luis.email)),
      ),
    );
    await assertFails(getDocs(collectionGroup(databaseFor(pablo), 'members')));
  });
});

describe('changing trips', () => {
  it('lets the owner replace the trip but not hand it over', async () => {
    const database = databaseFor(ana);
    await assertSucceeds(updateDoc(doc(database, 'trips', TRIP_ID), { sourceText: 'corrected' }));
    await assertFails(updateDoc(doc(database, 'trips', TRIP_ID), { ownerId: luis.uid }));
    await assertFails(updateDoc(doc(database, 'trips', TRIP_ID), { ownerEmail: luis.email }));
  });

  it('lets a writer mark reservations as booked, as a map', async () => {
    const database = databaseFor(luis);
    await assertSucceeds(
      updateDoc(doc(database, 'trips', TRIP_ID), {
        bookings: { L11: { time: '14:00' } },
        updatedAt: '2026-11-29T11:00:00Z',
      }),
    );
    await assertFails(updateDoc(doc(database, 'trips', TRIP_ID), { bookings: ['L11'] }));
    await assertFails(
      updateDoc(doc(databaseFor(marta), 'trips', TRIP_ID), { bookings: { L11: {} } }),
    );
  });

  it('lets a writer adjust the days, as a map, and a reader not', async () => {
    const dayChange = {
      changeId: 'change-1',
      createdAt: '2026-12-13T14:50:00Z',
      createdBy: luis.email,
      adjustments: [{ kind: 'delay', stopId: '3-4', minutes: 25 }],
    };
    await assertSucceeds(
      updateDoc(doc(databaseFor(luis), 'trips', TRIP_ID), {
        'dayChanges.2026-12-13': [dayChange],
        updatedAt: '2026-12-13T14:50:00Z',
      }),
    );
    await assertSucceeds(updateDoc(doc(databaseFor(ana), 'trips', TRIP_ID), { dayChanges: {} }));
    await assertFails(
      updateDoc(doc(databaseFor(luis), 'trips', TRIP_ID), { dayChanges: [dayChange] }),
    );
    await assertFails(
      updateDoc(doc(databaseFor(marta), 'trips', TRIP_ID), {
        'dayChanges.2026-12-13': [dayChange],
      }),
    );
  });

  it('lets a writer choose meals and nothing else', async () => {
    const database = databaseFor(luis);
    await assertSucceeds(
      updateDoc(doc(database, 'trips', TRIP_ID), {
        mealSelections: { '2-1': 'R02' },
        updatedAt: '2026-11-29T11:00:00Z',
      }),
    );
    await assertFails(updateDoc(doc(database, 'trips', TRIP_ID), { sourceText: 'hijacked' }));
    await assertFails(updateDoc(doc(database, 'trips', TRIP_ID), { title: 'Mío' }));
  });

  it('does not let readers or strangers change anything', async () => {
    const change = { mealSelections: { '2-1': 'R02' } };
    await assertFails(updateDoc(doc(databaseFor(marta), 'trips', TRIP_ID), change));
    await assertFails(updateDoc(doc(databaseFor(pablo), 'trips', TRIP_ID), change));
  });

  it('only lets the owner delete it', async () => {
    await assertFails(deleteDoc(doc(databaseFor(luis), 'trips', TRIP_ID)));
    await assertFails(deleteDoc(doc(databaseFor(pablo), 'trips', TRIP_ID)));
    await assertSucceeds(deleteDoc(doc(databaseFor(ana), 'trips', TRIP_ID)));
  });
});

describe('sharing by email', () => {
  it('lets only the owner add people, with a valid role', async () => {
    const newMember = doc(databaseFor(ana), 'trips', TRIP_ID, 'members', pablo.email);
    await assertSucceeds(setDoc(newMember, memberData(pablo.email, 'reader')));
    await assertFails(
      setDoc(
        doc(databaseFor(ana), 'trips', TRIP_ID, 'members', 'eva@example.com'),
        memberData('eva@example.com', 'owner' as 'reader'),
      ),
    );
    await assertFails(
      setDoc(
        doc(databaseFor(luis), 'trips', TRIP_ID, 'members', pablo.email),
        memberData(pablo.email, 'writer'),
      ),
    );
  });

  it('keys people by their lowercase email and never lists the owner', async () => {
    await assertFails(
      setDoc(
        doc(databaseFor(ana), 'trips', TRIP_ID, 'members', 'Eva@Example.com'),
        memberData('Eva@Example.com', 'reader'),
      ),
    );
    await assertFails(
      setDoc(
        doc(databaseFor(ana), 'trips', TRIP_ID, 'members', ana.email),
        memberData(ana.email, 'writer'),
      ),
    );
  });

  it('shows who has access to the people on the trip only', async () => {
    await assertSucceeds(getDocs(collection(databaseFor(marta), 'trips', TRIP_ID, 'members')));
    await assertFails(getDocs(collection(databaseFor(pablo), 'trips', TRIP_ID, 'members')));
  });

  it('lets the owner remove people and anyone leave, but not remove others', async () => {
    await assertFails(deleteDoc(doc(databaseFor(marta), 'trips', TRIP_ID, 'members', luis.email)));
    await assertSucceeds(
      deleteDoc(doc(databaseFor(marta), 'trips', TRIP_ID, 'members', marta.email)),
    );
    await assertSucceeds(deleteDoc(doc(databaseFor(ana), 'trips', TRIP_ID, 'members', luis.email)));
  });
});

describe('sharing by link', () => {
  function joinRequest(user: TestUser, overrides: Record<string, unknown> = {}) {
    return setDoc(doc(databaseFor(user), 'trips', TRIP_ID, 'members', user.email), {
      email: user.email,
      role: 'reader',
      tripId: TRIP_ID,
      inviteCode: INVITE_CODE,
      createdAt: '2026-11-29T10:00:00Z',
      ...overrides,
    });
  }

  it('lets only the owner create a link, with a long code', async () => {
    const invite = {
      tripId: TRIP_ID,
      role: 'writer',
      createdBy: ana.uid,
      createdAt: '2026-11-29T10:00:00Z',
    };
    await assertSucceeds(
      setDoc(doc(databaseFor(ana), 'invites', 'another-code-0123456789abc'), invite),
    );
    await assertFails(setDoc(doc(databaseFor(ana), 'invites', 'short'), invite));
    await assertFails(
      setDoc(doc(databaseFor(luis), 'invites', 'luis-code-0123456789abcdef'), {
        ...invite,
        createdBy: luis.uid,
      }),
    );
  });

  it('lets someone with the code read it, and only its creator list it', async () => {
    await assertSucceeds(getDoc(doc(databaseFor(pablo), 'invites', INVITE_CODE)));
    await assertFails(getDocs(collection(databaseFor(pablo), 'invites')));
    await assertFails(
      getDocs(query(collection(databaseFor(pablo), 'invites'), where('createdBy', '==', ana.uid))),
    );
    await assertSucceeds(
      getDocs(query(collection(databaseFor(ana), 'invites'), where('createdBy', '==', ana.uid))),
    );
    await assertFails(getDoc(doc(anonymousDatabase(), 'invites', INVITE_CODE)));
  });

  it('lets someone with the link join with the role it gives', async () => {
    await assertSucceeds(joinRequest(pablo));
    await assertSucceeds(getDoc(doc(databaseFor(pablo), 'trips', TRIP_ID)));
  });

  it('refuses a better role, a code for another trip, someone else’s email or an unverified email', async () => {
    await assertFails(joinRequest(pablo, { role: 'writer' }));
    await assertFails(joinRequest(pablo, { inviteCode: 'does-not-exist-0123456789' }));
    await assertFails(
      setDoc(doc(databaseFor(pablo), 'trips', TRIP_ID, 'members', 'eva@example.com'), {
        email: 'eva@example.com',
        role: 'reader',
        tripId: TRIP_ID,
        inviteCode: INVITE_CODE,
      }),
    );
    await assertFails(joinRequest(unverified));
  });

  it('lets only the owner delete the link', async () => {
    await assertFails(deleteDoc(doc(databaseFor(luis), 'invites', INVITE_CODE)));
    await assertSucceeds(deleteDoc(doc(databaseFor(ana), 'invites', INVITE_CODE)));
  });
});

describe('tickets', () => {
  const ticket = {
    reservationId: 'L11',
    name: 'entrada.pdf',
    sizeBytes: 10,
    chunkCount: 1,
    addedAt: '2026-11-29T10:00:00Z',
  };
  const chunk = { content: Bytes.fromUint8Array(new Uint8Array(10)) };
  const ticketOf = (user: TestUser) =>
    doc(databaseFor(user), 'trips', TRIP_ID, 'tickets', 'ticket-1');
  const chunkOf = (user: TestUser, index = '0') => doc(ticketOf(user), 'chunks', index);

  it('are added and removed by the owner and writers, and only read by readers', async () => {
    await assertSucceeds(setDoc(ticketOf(ana), ticket));
    await assertSucceeds(setDoc(chunkOf(luis), chunk));
    await assertSucceeds(getDoc(ticketOf(marta)));
    await assertSucceeds(getDoc(chunkOf(marta)));
    await assertFails(setDoc(ticketOf(marta), ticket));
    await assertFails(setDoc(chunkOf(marta), chunk));
    await assertFails(deleteDoc(ticketOf(marta)));
    await assertFails(deleteDoc(chunkOf(marta)));
    await assertSucceeds(deleteDoc(chunkOf(luis)));
    await assertSucceeds(deleteDoc(ticketOf(luis)));
  });

  it('are hidden from anyone who is not on the trip', async () => {
    await assertSucceeds(setDoc(ticketOf(ana), ticket));
    await assertSucceeds(setDoc(chunkOf(ana), chunk));
    await assertFails(getDoc(ticketOf(pablo)));
    await assertFails(getDoc(chunkOf(pablo)));
    await assertFails(getDocs(collection(databaseFor(pablo), 'trips', TRIP_ID, 'tickets')));
    await assertFails(getDocs(collectionGroup(databaseFor(ana), 'chunks')));
    await assertFails(setDoc(ticketOf(pablo), ticket));
    await assertFails(getDoc(doc(anonymousDatabase(), 'trips', TRIP_ID, 'tickets', 'ticket-1')));
  });

  it('cannot be too large nor hold anything else', async () => {
    await assertFails(setDoc(ticketOf(ana), { ...ticket, sizeBytes: 6_000_000 }));
    await assertFails(setDoc(ticketOf(ana), { ...ticket, extra: true }));
    await assertFails(setDoc(chunkOf(ana, '6'), chunk));
    await assertFails(setDoc(chunkOf(ana), { content: 'text' }));
    await assertFails(
      setDoc(chunkOf(ana), { content: Bytes.fromUint8Array(new Uint8Array(900_001)) }),
    );
  });
});

describe('private state (visited stops)', () => {
  it('lets each person read and write only their own', async () => {
    await assertSucceeds(getDoc(doc(databaseFor(luis), 'trips', TRIP_ID, 'userState', luis.uid)));
    await assertSucceeds(
      setDoc(doc(databaseFor(marta), 'trips', TRIP_ID, 'userState', marta.uid), {
        visitedStopIds: ['2-2'],
      }),
    );
    await assertFails(getDoc(doc(databaseFor(ana), 'trips', TRIP_ID, 'userState', luis.uid)));
    await assertFails(
      setDoc(doc(databaseFor(marta), 'trips', TRIP_ID, 'userState', luis.uid), {
        visitedStopIds: [],
      }),
    );
  });

  it('requires access to the trip', async () => {
    await assertFails(
      setDoc(doc(databaseFor(pablo), 'trips', TRIP_ID, 'userState', pablo.uid), {
        visitedStopIds: [],
      }),
    );
  });
});
