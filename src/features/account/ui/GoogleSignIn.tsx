import { useEffect, useRef, useState } from 'react';
import { isInstalledIosApp, type SignInFailure } from '../../../infrastructure/firebase';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { useAccount } from '../model/AccountContext';
import styles from './account.module.css';

function describeFailure(failure: SignInFailure): string | undefined {
  return failure === 'cancelled' ? undefined : es.account.failures[failure];
}

/**
 * The ways to sign in with Google. Where the browser supports it, Google's own
 * button and One Tap show the accounts already on the device (Android's native
 * account sheet); otherwise, a button opens Google's sign-in page.
 */
export function GoogleSignIn() {
  const account = useAccount();
  const buttonContainer = useRef<HTMLDivElement>(null);
  const [hasAccountPicker, setHasAccountPicker] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const { createAccountPicker, signInWithIdToken } = account;
  // In an installed iOS app Google's popups fail; the page redirect is the reliable way there.
  const isIphoneApp = isInstalledIosApp();
  const canUseAccountPicker = createAccountPicker !== undefined && !isIphoneApp;

  useEffect(() => {
    const container = buttonContainer.current;
    if (!canUseAccountPicker || container === null) {
      return;
    }
    let isCurrent = true;
    const picker = createAccountPicker((idToken) => {
      setIsSigningIn(true);
      void signInWithIdToken(idToken).then((result) => {
        if (isCurrent) {
          setIsSigningIn(false);
          setFailure(result.ok ? undefined : result.error);
        }
      });
    });
    void picker.renderButton(container).then((isRendered) => {
      if (isCurrent && isRendered) {
        setHasAccountPicker(true);
        void picker.promptOneTap();
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [canUseAccountPicker, createAccountPicker, signInWithIdToken]);

  async function signInWithPage() {
    setFailure(undefined);
    setIsSigningIn(true);
    const result = await account.signInWithGooglePage();
    setIsSigningIn(false);
    setFailure(result.ok ? undefined : result.error);
  }

  const failureText = failure === undefined ? undefined : describeFailure(failure);
  return (
    <div className={styles.signIn}>
      <div ref={buttonContainer} className={styles.googleButton} hidden={!hasAccountPicker} />
      {!hasAccountPicker && (
        <Button
          iconName="users"
          isFullWidth
          disabled={isSigningIn}
          onClick={() => void signInWithPage()}
        >
          {isSigningIn ? es.account.signingIn : es.account.signInWithGoogle}
        </Button>
      )}
      {/* An installed iPhone app has its own storage: Google cannot offer Safari's accounts. */}
      {isIphoneApp && !isSigningIn && (
        <p className={styles.signInNote}>{es.account.installedIphoneNote}</p>
      )}
      {isSigningIn && hasAccountPicker && <p role="status">{es.account.signingIn}</p>}
      {failureText !== undefined && (
        <p role="alert" className={styles.error}>
          {failureText}
        </p>
      )}
    </div>
  );
}
