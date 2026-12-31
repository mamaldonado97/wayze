import type { StoredTrip } from '../../../domain/trip';
import { replaceExchangeRate } from '../../import';
import { useReplaceTripSource } from '../../trips';

/** Saves a corrected exchange rate in the trip itself, so everyone on it sees it. */
export function useSaveExchangeRate({ tripId, sourceText }: StoredTrip) {
  const replaceTripSource = useReplaceTripSource();

  async function save(unitsPerEuro: number): Promise<boolean> {
    const changedText = replaceExchangeRate(sourceText, unitsPerEuro);
    if (changedText === undefined) {
      return false;
    }
    try {
      return (await replaceTripSource.mutateAsync({ tripId, sourceText: changedText })).ok;
    } catch {
      return false;
    }
  }

  return { save, isSaving: replaceTripSource.isPending };
}
