import styles from './WayziHero.module.css';
import { WAYZI_IMAGE_PATH } from './wayziImage';

const MASCOT_SIZE = 120;

interface WayziHeroProps {
  readonly title: string;
  readonly tagline: string;
  /** `tall` has less below it on a phone, and fills its side of the window on a computer. */
  readonly size?: 'regular' | 'tall';
}

/** The top of the screens someone new sees first: Wayzi on the way, over a title. */
export function WayziHero({ title, tagline, size = 'regular' }: WayziHeroProps) {
  return (
    <header className={`${styles.hero ?? ''} ${size === 'tall' ? (styles.tall ?? '') : ''}`}>
      <img
        src={WAYZI_IMAGE_PATH}
        alt=""
        className={styles.mascot}
        width={MASCOT_SIZE}
        height={MASCOT_SIZE}
      />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.tagline}>{tagline}</p>
    </header>
  );
}
