import {
  isValidEmailAddress,
  normalizeEmailAddress,
  type ShareLink,
  type TripSharing,
} from '../../src/domain/trip';
import type { AccountUser } from '../../src/infrastructure/firebase';
import { fail, succeed } from '../../src/shared/lib';
import type { FakeCloud } from './fakeCloud';

const FIXED_TIMESTAMP = '2026-11-29T10:00:00.000Z';

/** Sharing on top of {@link FakeCloud}, refusing what firestore.rules refuses. */
export function createFakeCloudSharing(cloud: FakeCloud, user: AccountUser): TripSharing {
  const ownedTrip = (tripId: string) => {
    const trip = cloud.trips.get(tripId);
    return trip?.ownerId === user.uid ? trip : undefined;
  };
  const offline = () => (cloud.isOffline ? fail('offline' as const) : undefined);

  return {
    addMember: ({ tripId, email, role }) => {
      const normalizedEmail = normalizeEmailAddress(email);
      if (!isValidEmailAddress(normalizedEmail)) {
        return Promise.resolve(fail('invalidEmail'));
      }
      if (normalizedEmail === user.email) {
        return Promise.resolve(fail('ownEmail'));
      }
      const trip = ownedTrip(tripId);
      const refusal = offline() ?? (trip === undefined ? fail('forbidden') : undefined);
      if (refusal !== undefined || trip === undefined) {
        return Promise.resolve(refusal ?? fail('forbidden'));
      }
      trip.members.set(normalizedEmail, role);
      cloud.notify(tripId);
      return Promise.resolve(succeed(undefined));
    },
    listMembers: (tripId) => {
      const trip = cloud.trips.get(tripId);
      const canRead =
        trip !== undefined && (trip.ownerId === user.uid || trip.members.has(user.email));
      if (!canRead) {
        return Promise.resolve(fail('forbidden'));
      }
      const members = [...trip.members.entries()]
        .map(([email, role]) => ({ email, role, displayName: undefined }))
        .sort((first, second) => first.email.localeCompare(second.email));
      return Promise.resolve(offline() ?? succeed(members));
    },
    updateMember: ({ tripId, email, newEmail, role }) => {
      const normalizedEmail = normalizeEmailAddress(newEmail);
      if (!isValidEmailAddress(normalizedEmail)) {
        return Promise.resolve(fail('invalidEmail'));
      }
      if (normalizedEmail === user.email) {
        return Promise.resolve(fail('ownEmail'));
      }
      const trip = ownedTrip(tripId);
      if (trip === undefined) {
        return Promise.resolve(fail('forbidden'));
      }
      trip.members.delete(email);
      trip.members.set(normalizedEmail, role);
      cloud.notify(tripId);
      return Promise.resolve(succeed(undefined));
    },
    removeMember: ({ tripId, email }) => {
      const trip = ownedTrip(tripId);
      if (trip === undefined) {
        return Promise.resolve(fail('forbidden'));
      }
      trip.members.delete(email);
      cloud.notify(tripId);
      return Promise.resolve(succeed(undefined));
    },
    createShareLink: ({ tripId, role }) => {
      if (ownedTrip(tripId) === undefined) {
        return Promise.resolve(fail('forbidden'));
      }
      const link: ShareLink = {
        code: `link-${String(cloud.invites.size + 1)}-0123456789abcdef`,
        tripId,
        role,
        createdAt: FIXED_TIMESTAMP,
      };
      cloud.invites.set(link.code, { ...link, createdBy: user.uid });
      return Promise.resolve(succeed(link));
    },
    listShareLinks: (tripId) =>
      Promise.resolve(
        succeed(
          [...cloud.invites.values()]
            .filter((invite) => invite.createdBy === user.uid && invite.tripId === tripId)
            .map(({ code, role, createdAt }) => ({ code, tripId, role, createdAt })),
        ),
      ),
    revokeShareLink: (link) => {
      cloud.invites.delete(link.code);
      return Promise.resolve(succeed(undefined));
    },
    joinTrip: (code) => {
      if (cloud.isOffline) {
        return Promise.resolve(fail('offline'));
      }
      const invite = cloud.invites.get(code);
      const trip = invite === undefined ? undefined : cloud.trips.get(invite.tripId);
      if (invite === undefined || trip === undefined) {
        return Promise.resolve(fail('linkNotFound'));
      }
      if (trip.ownerId !== user.uid && !trip.members.has(user.email)) {
        trip.members.set(user.email, invite.role);
      }
      return Promise.resolve(succeed(invite.tripId));
    },
  };
}
