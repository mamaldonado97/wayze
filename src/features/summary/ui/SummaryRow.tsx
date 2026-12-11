import { Link } from 'react-router';
import { Icon, type IconName } from '../../../shared/ui';
import styles from './summary.module.css';

/** Where a row leads: a screen, another site or a sheet. */
type RowAction =
  { readonly to: string } | { readonly href: string } | { readonly onOpen: () => void };

interface SummaryRowProps {
  readonly iconName: IconName;
  readonly tone?: 'teal' | 'warm';
  readonly title: string;
  readonly detail?: string | undefined;
  readonly count?: number;
  /** Says what happens, when a chevron alone would not. */
  readonly actionText?: string;
  readonly action?: RowAction;
}

function RowContent(props: SummaryRowProps) {
  const { iconName, tone = 'teal', title, detail, count, actionText, action } = props;
  return (
    <>
      <span className={`${styles.iconBox ?? ''} ${tone === 'warm' ? (styles.iconWarm ?? '') : ''}`}>
        <Icon name={iconName} />
      </span>
      <span className={styles.rowText}>
        <strong>{title}</strong> <span className={styles.rowDetail}>{detail}</span>
      </span>{' '}
      {count !== undefined && <span className={styles.count}>{count}</span>}
      {actionText !== undefined && <span className={styles.rowAction}>{actionText}</span>}
      {action !== undefined && actionText === undefined && <Icon name="chevronRight" size={18} />}
    </>
  );
}

/** One line of the essentials: an icon, what it is and, if it leads somewhere, the whole row to tap. */
export function SummaryRow(props: SummaryRowProps) {
  const { action } = props;
  const content = <RowContent {...props} />;
  if (action === undefined) {
    return <div className={styles.row}>{content}</div>;
  }
  if ('to' in action) {
    return (
      <Link to={action.to} className={styles.row}>
        {content}
      </Link>
    );
  }
  if ('href' in action) {
    return (
      <a href={action.href} className={styles.row} target="_blank" rel="noreferrer">
        {content}
      </a>
    );
  }
  return (
    <button type="button" className={styles.row} aria-haspopup="dialog" onClick={action.onOpen}>
      {content}
    </button>
  );
}
