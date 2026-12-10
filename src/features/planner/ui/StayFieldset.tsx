import type { LuggageKind, TripPace } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { canGiveStartingPoint, isFormDayTrip } from '../model/tripForm';
import { AddressField } from './AddressField';
import { FormField } from './FormField';
import type { TripFormSectionProps } from './tripFormProps';
import styles from './planner.module.css';

const { fields, luggageOptions, paceOptions } = es.planner;
const LUGGAGE_KINDS: readonly LuggageKind[] = ['carryOnOnly', 'checkedBag'];
const PACES: readonly TripPace[] = ['relaxed', 'normal', 'active'];

function isLuggageKind(value: string): value is LuggageKind {
  return LUGGAGE_KINDS.some((kind) => kind === value);
}

function isTripPace(value: string): value is TripPace {
  return PACES.some((pace) => pace === value);
}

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
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>{getLegend({ isDayTrip, hasStartingPoint })}</legend>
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
      <div className={styles.pair}>
        <FormField label={fields.travelerCount} error={errors.travelerCount}>
          {(control) => (
            <input
              {...control}
              type="number"
              inputMode="numeric"
              min={1}
              value={values.travelerCount}
              onChange={(event) => {
                onChange({ travelerCount: event.target.value });
              }}
            />
          )}
        </FormField>
        {/* Luggage only changes the airport rules: by car it stays in the boot. */}
        {values.travelMode === 'flight' && (
          <FormField label={fields.luggage}>
            {(control) => (
              <select
                {...control}
                value={values.luggage}
                onChange={(event) => {
                  if (isLuggageKind(event.target.value)) {
                    onChange({ luggage: event.target.value });
                  }
                }}
              >
                {LUGGAGE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {luggageOptions[kind]}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}
      </div>
      <FormField label={fields.pace}>
        {(control) => (
          <select
            {...control}
            value={values.pace}
            onChange={(event) => {
              if (isTripPace(event.target.value)) {
                onChange({ pace: event.target.value });
              }
            }}
          >
            {PACES.map((pace) => (
              <option key={pace} value={pace}>
                {paceOptions[pace]}
              </option>
            ))}
          </select>
        )}
      </FormField>
    </fieldset>
  );
}
