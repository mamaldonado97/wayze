import type { ReactNode } from 'react';
import styles from './Disclosure.module.css';
import { Icon } from './Icon';

interface DisclosureProps {
  /** Always in sight: a heading, or plain text for a minor detail. */
  readonly title: ReactNode;
  /** What is inside in a few words, readable without opening it. */
  readonly detail?: string | undefined;
  /** `plain` when it already sits inside a card. */
  readonly look?: 'card' | 'plain';
  readonly children: ReactNode;
}

/** Something few people need, folded under its title. */
export function Disclosure({ title, detail, look = 'card', children }: DisclosureProps) {
  return (
    <details className={`${styles.disclosure ?? ''} ${look === 'card' ? (styles.card ?? '') : ''}`}>
      <summary className={styles.header}>
        {title}
        {detail !== undefined && <span className={styles.detail}>{detail}</span>}
        <span className={styles.chevron}>
          <Icon name="chevronDown" size={18} />
        </span>
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
