import type { ReactNode } from 'react';
import { useNow } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { ButtonLink, ErrorState, InstallBanner, LoadingState } from '../../../shared/ui';
import { AccountMenu, DeviceOnlyNotice } from '../../account';
import { useDeleteDeviceTrip, useDeviceTripList } from '../model/accountTripQueries';
import {
  buildUnreadableTripCardModel,
  describeTripDeletion,
  type TripDeletionTarget,
} from '../model/tripCard';
import { useDeleteTrip, useTripList } from '../model/tripQueries';
import { buildTripsView, type TripRowView } from '../model/tripsView';
import { DeviceTripsUpload } from './DeviceTripsUpload';
import { EmptyTrips } from './EmptyTrips';
import { FeaturedTrip } from './FeaturedTrip';
import { TripRow } from './TripRow';
import styles from './TripsScreen.module.css';
import { UnreadableTripCard } from './UnreadableTripCard';

function confirmDeletion(
  trip: TripDeletionTarget,
  deleteFrom: { readonly mutate: (tripId: string) => void },
) {
  if (window.confirm(describeTripDeletion(trip).question)) {
    deleteFrom.mutate(trip.tripId);
  }
}

interface TripSectionProps<Item> {
  readonly title: string;
  readonly items: readonly Item[];
  readonly getKey: (item: Item) => string;
  readonly renderItem: (item: Item) => ReactNode;
}

function TripSection<Item>({ title, items, getKey, renderItem }: TripSectionProps<Item>) {
  if (items.length === 0) {
    return null;
  }
  return (
    <section>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={getKey(item)}>{renderItem(item)}</li>
        ))}
      </ul>
    </section>
  );
}

/** The trips of the account (or this device): the current one first, the rest by date. */
function TripsContent() {
  const tripsQuery = useTripList();
  const deleteTrip = useDeleteTrip();
  const deleteDeviceTrip = useDeleteDeviceTrip();
  // Signed in, those of this device are offered for upload, except the ones that cannot be read.
  const deviceUnreadableTrips = useDeviceTripList().unreadableTrips;
  const now = useNow();
  if (tripsQuery.isPending) {
    return <LoadingState />;
  }
  if (tripsQuery.isError) {
    return <ErrorState onRetry={() => void tripsQuery.refetch()} />;
  }

  const { trips, unreadableTrips } = tripsQuery.data;
  if (trips.length + unreadableTrips.length + deviceUnreadableTrips.length === 0) {
    return <EmptyTrips />;
  }
  const { featured, upcoming, past } = buildTripsView(trips, now);
  const unreadableEntries = [
    ...unreadableTrips.map((trip) => ({ trip, deleteFrom: deleteTrip })),
    ...deviceUnreadableTrips.map((trip) => ({ trip, deleteFrom: deleteDeviceTrip })),
  ];
  function onDelete(trip: TripDeletionTarget) {
    confirmDeletion(trip, deleteTrip);
  }
  const getRowKey = (trip: TripRowView) => trip.tripId;
  const renderRow = (trip: TripRowView) => <TripRow trip={trip} onDelete={onDelete} />;
  return (
    <div className={`${styles.trips ?? ''} ${featured ? (styles.withFeatured ?? '') : ''}`}>
      {featured !== undefined && <FeaturedTrip trip={featured} onDelete={onDelete} />}
      <div className={styles.plan}>
        <ButtonLink to={routes.planTrip()} iconName="plus" variant="secondary" isFullWidth>
          {es.home.importNew}
        </ButtonLink>
      </div>
      <div className={styles.lists}>
        <TripSection
          title={es.home.upcoming}
          items={upcoming}
          getKey={getRowKey}
          renderItem={renderRow}
        />
        <TripSection title={es.home.past} items={past} getKey={getRowKey} renderItem={renderRow} />
        <TripSection
          title={es.home.unreadableTitle}
          items={unreadableEntries}
          getKey={({ trip }) => `${trip.storage.kind}-${trip.tripId}`}
          renderItem={({ trip, deleteFrom }) => (
            <UnreadableTripCard
              card={buildUnreadableTripCardModel(trip)}
              onDelete={(target) => {
                confirmDeletion(target, deleteFrom);
              }}
            />
          )}
        />
        <DeviceOnlyNotice />
      </div>
    </div>
  );
}

/** "Mis viajes": the trips of the account (or this device), plus the way to add one. */
export function TripsScreen() {
  return (
    <main className={styles.page} data-wide-screen>
      <header className={styles.header}>
        <h1 className={styles.title}>{es.home.title}</h1>
        <AccountMenu />
      </header>
      <InstallBanner />
      <DeviceTripsUpload />
      <TripsContent />
      <footer className={styles.version}>
        {es.home.version(import.meta.env.VITE_APP_VERSION)}
      </footer>
    </main>
  );
}
