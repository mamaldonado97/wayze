import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { useAccount } from '../model/AccountContext';
import styles from './account.module.css';

/** Without an account: where the trips are, and a way to sign in. */
export function DeviceOnlyNotice() {
  const account = useAccount();
  if (!account.isAvailable || account.state.status === 'signedIn') {
    return null;
  }
  return (
    <section className={styles.deviceOnly} aria-label={es.account.label}>
      <p>{es.account.deviceOnlyStatus}</p>
      <Button variant="ghost" onClick={account.chooseToSignIn}>
        {es.account.signInWithGoogle}
      </Button>
    </section>
  );
}
