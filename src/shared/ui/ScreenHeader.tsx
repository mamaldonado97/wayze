import type { MouseEvent, ReactNode } from 'react';
import { es } from '../i18n';
import { ButtonLink } from './ButtonLink';
import styles from './ui.module.css';

interface ScreenHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly backTo?: string;
  /** Handed to the screen the back button opens. */
  readonly backState?: unknown;
  /** Runs when the back button is used, before going back. */
  readonly onBack?: (event: MouseEvent<HTMLAnchorElement>) => void;
  readonly actions?: ReactNode;
  /** `compact` for detail screens whose titles are long (a place, a meal), so they do not wrap. */
  readonly titleSize?: 'large' | 'compact';
}

export function ScreenHeader({
  title,
  subtitle,
  backTo,
  backState,
  onBack,
  actions,
  titleSize = 'large',
}: ScreenHeaderProps) {
  const titleClassName =
    titleSize === 'compact'
      ? `${styles.screenTitle ?? ''} ${styles.screenTitleCompact ?? ''}`
      : styles.screenTitle;
  return (
    <header className={styles.screenHeader}>
      {backTo !== undefined && (
        <ButtonLink
          to={backTo}
          state={backState}
          variant="ghost"
          isIconOnly
          iconName="arrowLeft"
          aria-label={es.common.back}
          className={styles.backButton}
          onClick={onBack}
        />
      )}
      <div className={styles.screenHeaderText}>
        <h1 className={titleClassName}>{title}</h1>
        {subtitle !== undefined && <p className={styles.screenSubtitle}>{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}
