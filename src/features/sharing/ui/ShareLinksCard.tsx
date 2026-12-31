import { es } from '../../../shared/i18n';
import { Card, LoadingState } from '../../../shared/ui';
import { SHARE_ROLES } from '../model/shareRoles';
import { useCreateShareLink, useRevokeShareLink, useShareLinks } from '../model/sharingQueries';
import { RoleLinkBlock } from './RoleLinkBlock';
import styles from './sharing.module.css';

interface ShareLinksCardProps {
  readonly tripId: string;
  readonly destination: string;
}

/** The owner creates a link of each kind to send (for example by WhatsApp) and switches it off. */
export function ShareLinksCard({ tripId, destination }: ShareLinksCardProps) {
  const links = useShareLinks(tripId);
  const createLink = useCreateShareLink(tripId);
  const revokeLink = useRevokeShareLink(tripId);
  const failure = [createLink.data, revokeLink.data, links.data].find(
    (result) => result?.ok === false,
  );
  const activeLinks = links.data?.ok === true ? links.data.value : [];
  return (
    <Card title={es.sharing.byLink.title}>
      <div className={styles.form}>
        <p className={styles.hint}>{es.sharing.byLink.intro}</p>
        {failure?.ok === false && (
          <p role="alert" className={styles.error}>
            {es.sharing.failures[failure.error]}
          </p>
        )}
        {links.isPending && <LoadingState />}
        {links.isSuccess &&
          SHARE_ROLES.map((role) => (
            <RoleLinkBlock
              key={role}
              role={role}
              links={activeLinks.filter((link) => link.role === role)}
              destination={destination}
              isCreating={createLink.isPending && createLink.variables === role}
              isBusy={createLink.isPending || revokeLink.isPending}
              onCreate={() => {
                createLink.mutate(role);
              }}
              onRevoke={(link) => {
                revokeLink.mutate(link);
              }}
            />
          ))}
      </div>
    </Card>
  );
}
