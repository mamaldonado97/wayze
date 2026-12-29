import styles from './WayziScene.module.css';
import { WAYZI_IMAGE_PATH } from './wayziImage';

interface WayziSceneProps {
  /** `journey`: a trip about to start. `lost`: a route that stops short of its end. */
  readonly kind: 'journey' | 'lost';
}

/** Wayzi in a small landscape, for screens with nothing else to show. */
export function WayziScene({ kind }: WayziSceneProps) {
  return (
    <div className={`${styles.scene ?? ''} ${styles[kind] ?? ''}`}>
      <img src={WAYZI_IMAGE_PATH} alt="" className={styles.mascot} />
    </div>
  );
}
