import { useState } from 'react';
import type { AddressSuggestion } from '../../../domain/places';
import { es } from '../../../shared/i18n';
import { Combobox } from '../../../shared/ui';
import { useAddressSuggestions } from '../model/usePlaceSuggestions';
import { FormField } from './FormField';

interface AddressFieldProps {
  readonly label: string;
  readonly hint: string;
  readonly error?: string | undefined;
  readonly value: string;
  /** The address was picked from the suggestions, so its position is known. */
  readonly isLocated: boolean;
  readonly onTextChange: (text: string) => void;
  readonly onPick: (suggestion: AddressSuggestion) => void;
}

/** An address that suggests places as one types; anything typed is still accepted as it is. */
export function AddressField({
  label,
  hint,
  error,
  value,
  isLocated,
  onTextChange,
  onPick,
}: AddressFieldProps) {
  const [isTyping, setIsTyping] = useState(false);
  const suggestions = useAddressSuggestions({ text: value, isTyping, isLocated });
  return (
    <FormField label={label} hint={hint} error={error}>
      {(control) => (
        <Combobox
          control={control}
          value={value}
          options={suggestions.options}
          status={suggestions.status}
          attribution={es.planner.placeSearch.addressAttribution}
          autoComplete="street-address"
          onInputChange={(text) => {
            setIsTyping(true);
            onTextChange(text);
          }}
          onSelect={(optionId) => {
            const suggestion = suggestions.findSuggestion(optionId);
            if (suggestion !== undefined) {
              setIsTyping(false);
              onPick(suggestion);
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
