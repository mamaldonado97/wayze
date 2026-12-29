import { useNow } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import {
  ButtonLink,
  EmptyState,
  ErrorState,
  InstallBanner,
  LoadingState,
  ScreenHeader,
} from '../../../shared/ui';
import { useDeleteDeviceTrip, useDeviceTripList } from '../model/accountTripQueries';
import {
  buildTripCardModel,
  buildUnreadableTripCardModel,
  describeTripDeletion,
  type TripDeletionTarget,
} from '../model/tripCard';
import { useDeleteTrip, useTripList } from '../model/tripQueries';
import { AccountMenu } from '../../account';
import { DeviceTripsUpload } from './DeviceTripsUpload';
import { TripCard } from './TripCard';
import { UnreadableTripCard } from './UnreadableTripCard';
import styles from './trips.module.css';

/** "Mis viajes": the trips of the account (or this device), plus the way to add one. */
export function TripsScreen() {
  const tripsQuery = useTripList();
  const deleteTrip = useDeleteTrip();
  const deleteDeviceTrip = useDeleteDeviceTrip();
  // Signed in, those of this device are offered for upload, except the ones that cannot be read.
  const deviceUnreadableTrips = useDeviceTripList().unreadableTrips;
  const now = useNow();
  const { trips = [], unreadableTrips = [] } = tripsQuery.data ?? {};
  const hasTrips = trips.length + unreadableTrips.length + deviceUnreadableTrips.length > 0;

  function confirmDeletion(card: TripDeletionTarget, deleteFrom: typeof deleteTrip) {
    if (window.confirm(describeTripDeletion(card).question)) {
      deleteFrom.mutate(card.tripId);
    }
  }

  return (
    <main className={styles.page}>
      <ScreenHeader title={es.home.title} />
      <AccountMenu />
      <InstallBanner />
      <DeviceTripsUpload />
      <div className={styles.actions}>
        <ButtonLink to={routes.planTrip()} iconName="plus" isFullWidth>
          {es.home.importNew}
        </ButtonLink>
      </div>
      {tripsQuery.isPending && <LoadingState />}
      {tripsQuery.isError && <ErrorState onRetry={() => void tripsQuery.refetch()} />}
      {tripsQuery.isSuccess && !hasTrips && (
        <EmptyState iconName="map" message={es.home.emptyState} />
      )}
      {tripsQuery.isSuccess && hasTrips && (
        <ul className={styles.tripList}>
          {trips.map((storedTrip) => (
            <li key={storedTrip.tripId}>
              <TripCard
                card={buildTripCardModel(storedTrip, now)}
                onDelete={(card) => {
                  confirmDeletion(card, deleteTrip);
                }}
              />
            </li>
          ))}
          {unreadableTrips.map((unreadableTrip) => (
            <li key={unreadableTrip.tripId}>
              <UnreadableTripCard
                card={buildUnreadableTripCardModel(unreadableTrip)}
                onDelete={(card) => {
                  confirmDeletion(card, deleteTrip);
                }}
              />
            </li>
          ))}
          {deviceUnreadableTrips.map((unreadableTrip) => (
            <li key={`device-${unreadableTrip.tripId}`}>
              <UnreadableTripCard
                card={buildUnreadableTripCardModel(unreadableTrip)}
                onDelete={(card) => {
                  confirmDeletion(card, deleteDeviceTrip);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
