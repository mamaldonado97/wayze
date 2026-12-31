import { useState } from 'react';
import { canReplaceTripContent, type StoredTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { describeExchangeRate } from '../model/exchangeRate';
import { ExchangeRateSheet } from './ExchangeRateSheet';
import styles from './summary.module.css';

const texts = es.summary.exchangeRate;

/** The rate behind the amounts in euros, for trips in another currency. */
export function ExchangeRateRow({ storedTrip }: { readonly storedTrip: StoredTrip }) {
  const [isEditing, setIsEditing] = useState(false);
  const rate = describeExchangeRate(storedTrip.trip.overview);
  const canEdit = canReplaceTripContent(storedTrip.storage);
  if (rate === undefined || (!rate.isKnown && !canEdit)) {
    return null;
  }
  return (
    <div className={styles.rateRow}>
      <span>{rate.text}</span>
      {canEdit && (
        <Button
          variant="ghost"
          aria-haspopup="dialog"
          onClick={() => {
            setIsEditing(true);
          }}
        >
          {rate.isKnown ? texts.change : texts.add}
        </Button>
      )}
      {isEditing && (
        <ExchangeRateSheet
          storedTrip={storedTrip}
          onClose={() => {
            setIsEditing(false);
          }}
        />
      )}
    </div>
  );
}
