import { useId, useState, type SubmitEvent } from 'react';
import type { StoredTrip } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { BottomSheet, Button } from '../../../shared/ui';
import { formatRateForInput, parseExchangeRate } from '../model/exchangeRate';
import { useSaveExchangeRate } from '../model/useSaveExchangeRate';
import styles from './summary.module.css';

const texts = es.summary.exchangeRate;

interface ExchangeRateSheetProps {
  readonly storedTrip: StoredTrip;
  readonly onClose: () => void;
}

/** Corrects how many units of the local currency one euro buys. */
export function ExchangeRateSheet({ storedTrip, onClose }: ExchangeRateSheetProps) {
  const { currency, unitsPerEuro } = storedTrip.trip.overview;
  const [text, setText] = useState(formatRateForInput(unitsPerEuro));
  const [error, setError] = useState<string>();
  const saveExchangeRate = useSaveExchangeRate(storedTrip);
  const inputId = useId();
  const errorId = `${inputId}-error`;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const rate = parseExchangeRate(text);
    if (rate === undefined) {
      setError(texts.invalid);
      return;
    }
    setError(undefined);
    if (await saveExchangeRate.save(rate)) {
      onClose();
    } else {
      setError(texts.saveFailed);
    }
  }

  return (
    <BottomSheet title={texts.title} closeLabel={es.summary.closeSheet} onClose={onClose}>
      <form className={styles.rateForm} onSubmit={(event) => void submit(event)} noValidate>
        <label htmlFor={inputId}>{texts.label(currency)}</label>
        <input
          id={inputId}
          className={styles.rateInput}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        {error !== undefined && (
          <p id={errorId} role="alert" className={styles.rateError}>
            {error}
          </p>
        )}
        <Button type="submit" iconName="check" isFullWidth disabled={saveExchangeRate.isSaving}>
          {texts.save}
        </Button>
      </form>
    </BottomSheet>
  );
}
