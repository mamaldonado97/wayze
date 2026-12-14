import type { ReactNode } from 'react';
import { Icon } from './Icon';
import styles from './ui.module.css';

export type BadgeTone =
  | 'free'
  | 'exterior'
  | 'paid'
  | 'meal'
  | 'done'
  | 'error'
  | 'neutral'
  | 'passingBy'
  | 'now'
  | 'selected';

interface BadgeProps {
  readonly tone: BadgeTone;
  readonly children: ReactNode;
}

const BADGE_ICON_SIZE = 14;

export function Badge({ tone, children }: BadgeProps) {
  return (
    <span className={`${styles.badge ?? ''} ${styles[`badge-${tone}`] ?? ''}`}>
      {/* Errors carry an icon, so they are not told apart from "De pago" by colour alone. */}
      {tone === 'error' && <Icon name="alert" size={BADGE_ICON_SIZE} />}
      {tone === 'passingBy' && <Icon name="walk" size={BADGE_ICON_SIZE} />}
      {tone === 'selected' && <Icon name="check" size={BADGE_ICON_SIZE} />}
      {children}
    </span>
  );
}
