import { useState } from 'react';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { useAccount } from '../model/AccountContext';
import styles from './account.module.css';

/** Who is signed in, with a way out; or, without an account, a way to sign in. */
export function AccountMenu() {
  const account = useAccount();
  const [isSigningOut, setIsSigningOut] = useState(false);
  if (!account.isAvailable) {
    return null;
  }
  if (account.state.status !== 'signedIn') {
    return (
      <section className={styles.accountBar} aria-label={es.account.label}>
        <p className={styles.accountText}>{es.account.deviceOnlyStatus}</p>
        <Button variant="secondary" onClick={account.chooseToSignIn}>
          {es.account.signInWithGoogle}
        </Button>
      </section>
    );
  }
  // Signing out erases this device's copy, and with it whatever was not sent yet.
  async function confirmAndSignOut() {
    setIsSigningOut(true);
    try {
      if (!(await account.hasUnsentChanges()) || window.confirm(es.account.unsentChangesQuestion)) {
        await account.signOut();
      }
    } finally {
      setIsSigningOut(false);
    }
  }

  const { user } = account.state;
  const name = user.displayName ?? user.email;
  return (
    <section className={styles.accountBar} aria-label={es.account.label}>
      {user.photoUrl === undefined ? (
        <span className={styles.avatar} aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
      ) : (
        <img className={styles.avatar} src={user.photoUrl} alt="" referrerPolicy="no-referrer" />
      )}
      <p className={styles.accountText}>
        <strong>{name}</strong>
        {user.displayName !== undefined && <span>{user.email}</span>}
      </p>
      <Button variant="ghost" disabled={isSigningOut} onClick={() => void confirmAndSignOut()}>
        {isSigningOut ? es.account.signingOut : es.account.signOut}
      </Button>
    </section>
  );
}
