import { useSyncExternalStore } from 'react';
import { es } from '../shared/i18n';
import { Button } from '../shared/ui';
import type { AppUpdates } from './appUpdates';
import styles from './UpdateNotice.module.css';

/** «Hay una versión nueva de Wayze», over any screen, until it is used or put off. */
export function UpdateNotice({ appUpdates }: { readonly appUpdates: AppUpdates }) {
  const isOffered = useSyncExternalStore(appUpdates.subscribe, appUpdates.isOffered);
  return (
    // Always there: screen readers only announce what changes inside a live region.
    <div role="status" className={styles.region}>
      {isOffered && (
        <div className={styles.notice}>
          <span className={styles.message}>{es.appUpdate.available}</span>
          <div className={styles.actions}>
            <Button variant="ghost" onClick={appUpdates.postpone}>
              {es.appUpdate.postpone}
            </Button>
            <Button onClick={appUpdates.apply}>{es.appUpdate.apply}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
