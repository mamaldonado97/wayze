import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { ButtonLink, WayziScene } from '../../../shared/ui';
import { DeviceOnlyNotice } from '../../account';
import styles from './EmptyTrips.module.css';

/** "Mis viajes" before the first trip: one thing to do, with Wayzi ready to go. */
export function EmptyTrips() {
  return (
    <div className={styles.empty}>
      <WayziScene kind="journey" />
      <div className={styles.text}>
        <h2 className={styles.title}>{es.home.emptyTitle}</h2>
        <p className={styles.description}>{es.home.emptyDescription}</p>
        <ButtonLink to={routes.planTrip()} iconName="plus" className={styles.action}>
          {es.home.planFirst}
        </ButtonLink>
        <DeviceOnlyNotice />
      </div>
    </div>
  );
}
