import { Fragment } from 'react';
import { Link } from 'react-router';
import { es } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import type { PreviewRow } from '../model/bookingPreviewView';
import { RemoveStopButton } from './RemoveStopButton';
import styles from './replanning.module.css';

interface PreviewStopRowProps {
  readonly row: Extract<PreviewRow, { kind: 'stop' }>;
  /** Takes a closed visit off the day; `undefined` for someone who can only look at the trip. */
  readonly onRemoveStop: ((stopId: string) => void) | undefined;
}

/** One stop of «Así quedaría el día», with its new time and its warnings. */
export function PreviewStopRow({ row, onRemoveStop }: PreviewStopRowProps) {
  const { preview } = es.replanning;
  return (
    <li
      className={`${styles.previewRow ?? ''} ${row.fixedLabel === undefined ? '' : (styles.previewFixed ?? '')}`}
    >
      <span className={styles.previewTimes}>
        <span className={styles.previewTime}>{row.time}</span>
        {row.previousTime !== undefined && (
          <>
            <s className={styles.previousTime} aria-hidden="true">
              {row.previousTime}
            </s>
            <span className={styles.visuallyHidden}>{preview.before(row.previousTime)}</span>
          </>
        )}
      </span>
      <div className={styles.previewBody}>
        <span className={styles.previewTitle}>{row.title}</span>
        <span className={styles.previewChange}>
          {row.fixedLabel === undefined ? (
            row.change
          ) : (
            <>
              <Icon name="lock" size={14} />
              {row.fixedLabel}
            </>
          )}
        </span>
        {row.warnings.map((warning) => (
          <Fragment key={warning.text}>
            <p className={styles.previewWarning}>
              <Icon name="alert" size={16} />
              <span>
                {warning.text}{' '}
                {warning.link !== undefined && (
                  <Link to={warning.link.to}>{warning.link.label}</Link>
                )}
              </span>
            </p>
            {onRemoveStop !== undefined && warning.removableStop !== undefined && (
              <RemoveStopButton stop={warning.removableStop} onRemove={onRemoveStop} />
            )}
          </Fragment>
        ))}
      </div>
    </li>
  );
}
