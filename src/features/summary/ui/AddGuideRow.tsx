import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { SummaryRow } from './SummaryRow';

/** The way to add the guide while the trip has none: among the essentials, so it is not missed. */
export function AddGuideRow({ tripId }: { readonly tripId: string }) {
  return (
    <SummaryRow
      iconName="book"
      title={es.guide.add}
      detail={es.guide.cardEmpty}
      action={{ to: routes.guide(tripId) }}
    />
  );
}
