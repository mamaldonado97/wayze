import type { ShareLink } from '../../../domain/trip';
import { useCopyToClipboard } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { buildShareLinkUrl } from '../model/shareLinkUrl';
import styles from './sharing.module.css';

interface ShareLinkItemProps {
  readonly link: ShareLink;
  readonly destination: string;
  readonly isRevoking: boolean;
  readonly onRevoke: (link: ShareLink) => void;
}

/** One active link: copy it, hand it to the phone's share sheet, or switch it off. */
export function ShareLinkItem({ link, destination, isRevoking, onRevoke }: ShareLinkItemProps) {
  const clipboard = useCopyToClipboard();
  const url = buildShareLinkUrl({
    code: link.code,
    origin: window.location.origin,
    basePath: import.meta.env.BASE_URL,
  });
  const roleName = es.sharing.roles[link.role];
  // Not every browser has a share sheet (desktop Firefox, for one).
  const canUseShareSheet = 'share' in navigator;
  return (
    <li className={styles.link}>
      <input
        className={styles.input}
        readOnly
        value={url}
        aria-label={es.sharing.byLink.linkLabel(roleName)}
        onFocus={(event) => {
          event.target.select();
        }}
      />
      <div className={styles.linkActions}>
        <Button variant="secondary" iconName="copy" onClick={() => void clipboard.copy(url)}>
          {clipboard.status === 'copied' ? es.sharing.byLink.copied : es.sharing.byLink.copy}
        </Button>
        {canUseShareSheet && (
          <Button
            variant="secondary"
            iconName="share"
            onClick={() => {
              navigator
                .share({ title: es.appName, text: es.sharing.byLink.shareText(destination), url })
                .catch(() => undefined);
            }}
          >
            {es.sharing.byLink.share}
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={isRevoking}
          aria-label={es.sharing.byLink.revokeLabel(roleName)}
          onClick={() => {
            onRevoke(link);
          }}
        >
          {es.sharing.byLink.revoke}
        </Button>
      </div>
    </li>
  );
}
