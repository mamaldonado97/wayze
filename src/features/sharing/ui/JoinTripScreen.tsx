import { Navigate, useParams } from 'react-router';
import type { JoinTripFailure } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Button, ButtonLink, LoadingState, WayziStatus } from '../../../shared/ui';
import { useAccount } from '../../account';
import { useJoinTrip } from '../model/sharingQueries';
import { TripInvitation } from './TripInvitation';

interface JoinFailureProps {
  readonly failure: JoinTripFailure;
  readonly onRetry: () => void;
}

function JoinFailure({ failure, onRetry }: JoinFailureProps) {
  const { title, message } = es.sharing.join.failures[failure];
  // A link that was switched off will not work however many times it is tried.
  const canRetry = failure !== 'linkNotFound';
  return (
    <main>
      <WayziStatus title={title} message={message}>
        {canRetry && <Button onClick={onRetry}>{es.sharing.join.retry}</Button>}
        <ButtonLink to={routes.home()} variant={canRetry ? 'ghost' : 'secondary'}>
          {es.common.goHome}
        </ButtonLink>
      </WayziStatus>
    </main>
  );
}

/**
 * Where a share link lands, often the first thing someone sees of Wayze.
 * Signed out, it says what the link is and asks to sign in, instead of the
 * welcome screen; signed in, it joins the trip and opens it.
 */
export function JoinTripScreen() {
  const { code = '' } = useParams();
  const { state } = useAccount();
  const joined = useJoinTrip(code);

  if (state.status === 'signedOut') {
    return <TripInvitation />;
  }
  if (joined.data?.ok === true) {
    return <Navigate to={routes.trip(joined.data.value)} replace />;
  }
  if (joined.isFetching || (joined.data === undefined && !joined.isError)) {
    return <LoadingState />;
  }
  return (
    <JoinFailure failure={joined.data?.error ?? 'unknown'} onRetry={() => void joined.refetch()} />
  );
}
