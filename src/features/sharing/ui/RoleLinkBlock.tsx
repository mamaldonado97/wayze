import { useId } from 'react';
import type { ShareLink, ShareRole } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { ShareLinkItem } from './ShareLinkItem';
import styles from './sharing.module.css';

const { byLink, roles, roleHints } = es.sharing;

interface RoleLinkBlockProps {
  readonly role: ShareRole;
  /** One at most, except for those created when several were allowed. */
  readonly links: readonly ShareLink[];
  readonly destination: string;
  readonly isCreating: boolean;
  readonly isBusy: boolean;
  readonly onCreate: () => void;
  readonly onRevoke: (link: ShareLink) => void;
}

/** What a kind of link lets people do, with the link or, while there is none, the way to create it. */
export function RoleLinkBlock(props: RoleLinkBlockProps) {
  const { role, links, destination, isCreating, isBusy, onCreate, onRevoke } = props;
  const titleId = useId();
  return (
    <section className={styles.roleLink} aria-labelledby={titleId}>
      <div>
        <h3 id={titleId} className={styles.roleLinkTitle}>
          {roles[role]}
        </h3>
        <p className={styles.hint}>{roleHints[role]}</p>
      </div>
      {links.length === 0 ? (
        <Button
          iconName="plus"
          variant="secondary"
          isFullWidth
          disabled={isBusy}
          aria-label={isCreating ? undefined : byLink.createLabel(roles[role])}
          onClick={onCreate}
        >
          {isCreating ? byLink.creating : byLink.create}
        </Button>
      ) : (
        <ul className={styles.links}>
          {links.map((link) => (
            <ShareLinkItem
              key={link.code}
              link={link}
              destination={destination}
              isRevoking={isBusy}
              onRevoke={onRevoke}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
