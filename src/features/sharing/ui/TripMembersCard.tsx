import type { TripMember } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { Card, LoadingState } from '../../../shared/ui';
import {
  useRemoveMember,
  useShareLinks,
  useTripMembers,
  useUpdateMember,
} from '../model/sharingQueries';
import { TripMemberRow } from './TripMemberRow';
import styles from './sharing.module.css';

interface TripMembersCardProps {
  readonly tripId: string;
  readonly ownerEmail: string;
  /** Only the owner can change or remove people. */
  readonly isOwner: boolean;
}

/** Who has the trip: the owner and everyone it is shared with. */
export function TripMembersCard({ tripId, ownerEmail, isOwner }: TripMembersCardProps) {
  const members = useTripMembers(tripId);
  const updateMember = useUpdateMember(tripId);
  const removeMember = useRemoveMember(tripId);
  const links = useShareLinks(tripId, isOwner);
  const activeLinks = links.data?.ok === true ? links.data.value : [];

  function confirmAndRemove(member: TripMember) {
    const name = member.displayName ?? member.email;
    if (!window.confirm(es.sharing.people.removeConfirmation(name))) {
      return;
    }
    const shouldRevokeLinks =
      activeLinks.length > 0 &&
      window.confirm(es.sharing.people.disableLinksQuestion(activeLinks.length));
    removeMember.mutate({
      email: member.email,
      linksToRevoke: shouldRevokeLinks ? activeLinks : [],
    });
  }

  const failure = [members.data, updateMember.data, removeMember.data].find(
    (result) => result?.ok === false,
  );
  const people = members.data?.ok === true ? members.data.value : [];
  return (
    <Card title={es.sharing.people.title}>
      <ul className={styles.people} aria-label={es.sharing.people.title}>
        <li className={styles.member}>
          <span>{es.sharing.people.owner(ownerEmail)}</span>
        </li>
        {people.map((member) => (
          <TripMemberRow
            key={member.email}
            member={member}
            canEdit={isOwner}
            isBusy={updateMember.isPending || removeMember.isPending || links.isLoading}
            onUpdate={(update) => updateMember.mutateAsync(update)}
            onRemove={confirmAndRemove}
          />
        ))}
      </ul>
      {members.isPending && <LoadingState />}
      {members.isSuccess && members.data.ok && people.length === 0 && (
        <p className={styles.hint}>{es.sharing.people.empty}</p>
      )}
      {failure?.ok === false && (
        <p role="alert" className={styles.error}>
          {es.sharing.failures[failure.error]}
        </p>
      )}
      {!isOwner && <p className={styles.hint}>{es.sharing.people.onlyOwnerShares}</p>}
    </Card>
  );
}
