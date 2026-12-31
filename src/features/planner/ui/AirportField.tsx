import { useState } from 'react';
import type { Airport } from '../../../domain/places';
import { es } from '../../../shared/i18n';
import { Combobox } from '../../../shared/ui';
import { useAirportSuggestions } from '../model/usePlaceSuggestions';
import { FormField } from './FormField';

interface AirportFieldProps {
  readonly label: string;
  /** A shorter label to show, when the block's heading already says arrival or departure. */
  readonly visibleLabel?: string | undefined;
  readonly error?: string | undefined;
  readonly value: string;
  readonly onTextChange: (text: string) => void;
  readonly onPick: (airport: Airport) => void;
}

/** An airport, suggested from the bundled list by city, name or IATA code. */
export function AirportField(props: AirportFieldProps) {
  const { label, visibleLabel, error, value, onTextChange, onPick } = props;
  const [isTyping, setIsTyping] = useState(false);
  const suggestions = useAirportSuggestions({ text: value, isTyping });
  return (
    <FormField label={label} visibleLabel={visibleLabel} error={error}>
      {(control) => (
        <Combobox
          control={control}
          value={value}
          options={suggestions.options}
          status={suggestions.status}
          placeholder={es.planner.fields.airportPlaceholder}
          onInputChange={(text) => {
            setIsTyping(true);
            onTextChange(text);
          }}
          onSelect={(optionId) => {
            const airport = suggestions.findAirport(optionId);
            if (airport !== undefined) {
              setIsTyping(false);
              onPick(airport);
            }
          }}
          onFocusChange={(isFocused) => {
            if (!isFocused) {
              setIsTyping(false);
            }
          }}
        />
      )}
    </FormField>
  );
}
