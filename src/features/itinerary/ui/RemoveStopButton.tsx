import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import type { RemovableStop } from '../model/closureWarnings';

interface RemoveStopButtonProps {
  readonly stop: RemovableStop;
  readonly onRemove: (stopId: string) => void;
}

/** «Quitar del itinerario», in the warning of a visit that will be closed. */
export function RemoveStopButton({ stop, onRemove }: RemoveStopButtonProps) {
  return (
    <Button
      variant="secondary"
      aria-label={es.replanning.preview.removeLabel(stop.title)}
      onClick={() => {
        onRemove(stop.stopId);
      }}
    >
      {es.replanning.preview.remove}
    </Button>
  );
}
