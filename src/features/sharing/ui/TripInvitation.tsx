import { es } from '../../../shared/i18n';
import { Icon, WayziHero } from '../../../shared/ui';
import { GoogleSignIn } from '../../account';
import styles from './TripInvitation.module.css';

/** A share link opened signed out. Whose trip it is, and where to, is only known after signing in. */
export function TripInvitation() {
  const { title, tagline, benefitsTitle, benefits, accountNote } = es.sharing.join;
  return (
    <main className={styles.invitation} data-wide-screen>
      <WayziHero title={title} tagline={tagline} size="tall" />
      <div className={styles.details}>
        <section className={styles.benefits}>
          <h2 className={styles.benefitsTitle}>{benefitsTitle}</h2>
          <ul className={styles.benefitList}>
            {benefits.map((benefit) => (
              <li key={benefit.text} className={styles.benefit}>
                <span className={styles.benefitIcon}>
                  <Icon name={benefit.icon} />
                </span>
                {benefit.text}
              </li>
            ))}
          </ul>
        </section>
        <div className={styles.actions}>
          <GoogleSignIn />
          <p className={styles.note}>{accountNote}</p>
        </div>
      </div>
    </main>
  );
}
