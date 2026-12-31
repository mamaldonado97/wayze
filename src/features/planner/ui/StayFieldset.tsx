import type { LuggageKind, TripPace } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { canGiveStartingPoint, isFormDayTrip } from '../model/tripForm';
import { AddressField } from './AddressField';
import { ChoiceGroup, type ChoiceOption } from './ChoiceGroup';
import { FormSection } from './FormSection';
import { TravelerCountField } from './TravelerCountField';
import type { TripFormSectionProps } from './tripFormProps';

const { fields, luggageOptions, paceOptions } = es.planner;

const LUGGAGE_OPTIONS: readonly ChoiceOption<LuggageKind>[] = [
  { value: 'carryOnOnly', label: luggageOptions.carryOnOnly },
  { value: 'checkedBag', label: luggageOptions.checkedBag },
];

const PACE_OPTIONS: readonly ChoiceOption<TripPace>[] = [
  { value: 'relaxed', label: paceOptions.relaxed },
  { value: 'normal', label: paceOptions.normal },
  { value: 'active', label: paceOptions.active },
];

function getLegend(params: { isDayTrip: boolean; hasStartingPoint: boolean }): string {
  if (params.hasStartingPoint) {
    return es.planner.sections.dayTripByCar;
  }
  return params.isDayTrip ? es.planner.sections.dayTripTravelers : es.planner.sections.stay;
}

/**
 * Where the travellers sleep (on a day trip by car, where they arrive, if
 * they want to say), how many they are and their pace.
 */
export function StayFieldset({ values, errors, onChange }: TripFormSectionProps) {
  const isDayTrip = isFormDayTrip(values);
  const hasStartingPoint = canGiveStartingPoint(values);
  return (
    <FormSection
      title={getLegend({ isDayTrip, hasStartingPoint })}
      iconName={isDayTrip ? 'users' : 'home'}
    >
      {!isDayTrip && (
        <AddressField
          label={fields.accommodationAddress}
          hint={fields.accommodationAddressHint}
          error={errors.accommodationAddress}
          value={values.accommodationAddress}
          isLocated={values.accommodationCoordinates !== null}
          onTextChange={(text) => {
            onChange({ accommodationAddress: text });
          }}
          onPick={(suggestion) => {
            onChange({
              accommodationAddress: suggestion.address,
              accommodationCoordinates: suggestion.coordinates,
            });
          }}
        />
      )}
      {hasStartingPoint && (
        <AddressField
          label={fields.startingPoint}
          hint={fields.startingPointHint}
          value={values.startingPoint}
          isLocated={values.startingPointCoordinates !== null}
          onTextChange={(text) => {
            onChange({ startingPoint: text });
          }}
          onPick={(suggestion) => {
            onChange({
              startingPoint: suggestion.address,
              startingPointCoordinates: suggestion.coordinates,
            });
          }}
        />
      )}
      <TravelerCountField
        value={values.travelerCount}
        error={errors.travelerCount}
        onChange={(travelerCount) => {
          onChange({ travelerCount });
        }}
      />
      {/* Luggage only matters for the last day before a flight: by car it stays in the boot. */}
      {values.travelMode === 'flight' && (
        <ChoiceGroup
          label={fields.luggage}
          options={LUGGAGE_OPTIONS}
          value={values.luggage}
          onChange={(luggage) => {
            onChange({ luggage });
          }}
        />
      )}
      <ChoiceGroup
        label={fields.pace}
        options={PACE_OPTIONS}
        value={values.pace}
        onChange={(pace) => {
          onChange({ pace });
        }}
      />
    </FormSection>
  );
}
