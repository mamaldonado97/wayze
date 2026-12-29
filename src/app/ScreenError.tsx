import { es } from '../shared/i18n';
import { routes } from '../shared/lib';
import { Button, ButtonLink, ErrorState } from '../shared/ui';

/**
 * What a screen that breaks leaves instead of itself. Reloading also fixes
 * the usual cause after an update: a part of the old version that is gone.
 */
export function ScreenError() {
  return (
    <ErrorState title={es.common.screenFailedTitle} message={es.common.screenFailedDescription}>
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        {es.common.reload}
      </Button>
      <ButtonLink to={routes.home()} variant="secondary">
        {es.common.goHome}
      </ButtonLink>
    </ErrorState>
  );
}
