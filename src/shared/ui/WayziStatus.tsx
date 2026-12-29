import type { ReactNode } from 'react';
import { WayziScene } from './WayziScene';
import styles from './WayziStatus.module.css';

interface WayziStatusProps {
  readonly title: string;
  readonly message: string;
  /** The ways on from here. */
  readonly children: ReactNode;
}

/** A whole screen for something that cannot be reached: a link, a trip, a page. */
export function WayziStatus({ title, message, children }: WayziStatusProps) {
  return (
    <div className={styles.status} role="alert">
      <WayziScene kind="lost" />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.message}>{message}</p>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
