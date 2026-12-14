import { es } from '../../../shared/i18n';
import { Button, Icon, InstallBanner } from '../../../shared/ui';
import { useAccount } from '../model/AccountContext';
import { DayPreview } from './DayPreview';
import { GoogleSignIn } from './GoogleSignIn';
import styles from './welcome.module.css';

const MASCOT_PATH = `${import.meta.env.BASE_URL}wayzi.svg`;
const MASCOT_SIZE = 120;

/** First screen: sign in with Google to keep trips in the cloud, or use the app on this device only. */
export function WelcomeScreen() {
  const account = useAccount();
  return (
    <main className={styles.welcome}>
      <header className={styles.hero}>
        <img
          src={MASCOT_PATH}
          alt=""
          className={styles.mascot}
          width={MASCOT_SIZE}
          height={MASCOT_SIZE}
        />
        <h1 className={styles.title}>{es.appName}</h1>
        <p className={styles.tagline}>{es.account.tagline}</p>
      </header>
      <DayPreview />
      <ul className={styles.benefits}>
        {es.account.benefits.map((benefit) => (
          <li key={benefit.text} className={styles.benefit}>
            <span className={styles.benefitIcon}>
              <Icon name={benefit.icon} />
            </span>
            {benefit.text}
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <InstallBanner />
        <GoogleSignIn />
        <Button variant="ghost" isFullWidth onClick={account.continueWithoutAccount}>
          {es.account.continueWithoutAccount}
        </Button>
        <p className={styles.note}>{es.account.withoutAccountNote}</p>
      </div>
    </main>
  );
}
