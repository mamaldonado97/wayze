import type { Trip } from '../../../domain/trip';
import { useNow } from '../../../shared/hooks';
import { getDeviceTimeZone } from '../../../shared/lib';
import { Icon } from '../../../shared/ui';
import { buildTimeZoneNotice } from '../model/timeZoneNotice';
import styles from './itinerary.module.css';

interface TimeZoneNoticeProps {
  readonly trip: Trip;
}

/** Says whose clock the times follow, only while the device keeps a different one. */
export function TimeZoneNotice({ trip }: TimeZoneNoticeProps) {
  const now = useNow();
  const notice = buildTimeZoneNotice({ trip, now, deviceTimeZone: getDeviceTimeZone() });
  if (notice === undefined) {
    return null;
  }
  return (
    <p className={styles.timeZoneNotice}>
      <Icon name="clock" size={16} />
      {notice}
    </p>
  );
}
