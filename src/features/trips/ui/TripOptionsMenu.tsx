import { es } from '../../../shared/i18n';
import { Icon, MenuButton, MenuItem } from '../../../shared/ui';
import { describeTripDeletion, type TripDeletionTarget } from '../model/tripCard';

interface TripOptionsMenuProps {
  readonly trip: TripDeletionTarget;
  readonly onDelete: (trip: TripDeletionTarget) => void;
}

/** What is rarely done with a trip, kept away from opening it. */
export function TripOptionsMenu({ trip, onDelete }: TripOptionsMenuProps) {
  return (
    <MenuButton label={es.home.optionsLabel(trip.destination)} trigger={<Icon name="more" />}>
      {(close) => (
        <MenuItem
          isDestructive
          onClick={() => {
            close();
            onDelete(trip);
          }}
        >
          {describeTripDeletion(trip).label}
        </MenuItem>
      )}
    </MenuButton>
  );
}
