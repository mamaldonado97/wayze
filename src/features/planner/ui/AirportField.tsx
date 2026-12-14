import { useState } from 'react';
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
  readonly onChange: (text: string) => void;
}

/** An airport, suggested from the bundled list by city, name or IATA code. */
export function AirportField({ label, visibleLabel, error, value, onChange }: AirportFieldProps) {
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
            onChange(text);
          }}
          onSelect={(optionId) => {
            const airportName = suggestions.findAirportName(optionId);
            if (airportName !== undefined) {
              setIsTyping(false);
              onChange(airportName);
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
