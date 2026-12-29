import type { TripStorage, UnreadableTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { assertNever } from '../../../shared/lib';

/** `sharedWithMe`: someone else's account trip; deleting it only leaves it. */
export type TripCardLocation = 'device' | 'account' | 'sharedWithMe';

/** Where the trip is kept, which also decides what deleting it means. */
export function getTripCardLocation(storage: TripStorage): TripCardLocation {
  switch (storage.kind) {
    case 'device':
      return 'device';
    case 'cloud':
      return storage.role === 'owner' ? 'account' : 'sharedWithMe';
    default:
      return assertNever(storage);
  }
}

export interface TripDeletionTarget {
  readonly tripId: string;
  readonly destination: string;
  readonly location: TripCardLocation;
}

/** What the card of a trip that cannot be opened shows. */
export interface UnreadableTripCardModel extends TripDeletionTarget {
  readonly sourceText: string;
}

export function buildUnreadableTripCardModel(
  unreadableTrip: UnreadableTrip,
): UnreadableTripCardModel {
  return {
    tripId: unreadableTrip.tripId,
    destination: unreadableTrip.title ?? es.home.unreadable.untitled,
    location: getTripCardLocation(unreadableTrip.storage),
    sourceText: unreadableTrip.sourceText,
  };
}

/** Where a trip is kept, said only when it is not in the person's own account. */
export function getTripLocationNote(location: TripCardLocation): string | undefined {
  switch (location) {
    case 'device':
      return es.home.savedOnDevice;
    case 'account':
      return undefined;
    case 'sharedWithMe':
      return es.home.sharedWithMe;
    default:
      return assertNever(location);
  }
}

/** The delete option's label and the question it asks first, by where the trip is kept. */
export function describeTripDeletion(card: TripDeletionTarget): {
  label: string;
  question: string;
} {
  const { destination } = card;
  switch (card.location) {
    case 'device':
      return {
        label: es.home.deleteTrip(destination),
        question: es.home.deleteConfirmation(destination),
      };
    case 'account':
      return {
        label: es.home.deleteTrip(destination),
        question: es.home.deleteAccountTripConfirmation(destination),
      };
    case 'sharedWithMe':
      return {
        label: es.home.leaveTrip(destination),
        question: es.home.leaveConfirmation(destination),
      };
    default:
      return assertNever(card.location);
  }
}
