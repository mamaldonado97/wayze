import { useState } from 'react';
import { es } from '../../../shared/i18n';
import { MenuButton, MenuItem } from '../../../shared/ui';
import { useAccount } from '../model/AccountContext';
import styles from './account.module.css';

/** The avatar of who is signed in, with the way out inside. Nothing without an account. */
export function AccountMenu() {
  const account = useAccount();
  const [isSigningOut, setIsSigningOut] = useState(false);
  if (account.state.status !== 'signedIn') {
    return null;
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
  const avatar =
    user.photoUrl === undefined ? (
      name.charAt(0).toUpperCase()
    ) : (
      <img className={styles.avatarPhoto} src={user.photoUrl} alt="" referrerPolicy="no-referrer" />
    );
  return (
    <MenuButton
      label={es.account.openMenu(name)}
      trigger={avatar}
      triggerClassName={styles.avatarButton}
    >
      {() => (
        <>
          <p className={styles.identity}>
            <strong>{name}</strong>
            {user.displayName !== undefined && <span>{user.email}</span>}
          </p>
          <MenuItem isDisabled={isSigningOut} onClick={() => void confirmAndSignOut()}>
            {isSigningOut ? es.account.signingOut : es.account.signOut}
          </MenuItem>
        </>
      )}
    </MenuButton>
  );
}
