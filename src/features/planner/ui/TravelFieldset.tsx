import type { TravelMode } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { isFormDayTrip } from '../model/tripForm';
import { ChoiceGroup, type ChoiceOption } from './ChoiceGroup';
import { FormSection } from './FormSection';
import { JourneyEndFields, type JourneyEndLabels } from './JourneyEndFields';
import { PassportControlChoice } from './PassportControlChoice';
import type { TripFormSectionProps } from './tripFormProps';

const { fields, travelModeOptions } = es.planner;

const TRAVEL_MODE_OPTIONS: readonly ChoiceOption<TravelMode>[] = [
  { value: 'flight', label: travelModeOptions.flight, iconName: 'plane' },
  { value: 'car', label: travelModeOptions.car, iconName: 'car' },
];

const TRAVEL_MODE_ICONS = { flight: 'plane', car: 'car' } as const;

const ARRIVAL_LABELS: Readonly<Record<TravelMode, JourneyEndLabels>> = {
  flight: {
    title: fields.arrival,
    iconName: TRAVEL_MODE_ICONS.flight,
    date: fields.arrivalDate,
    time: fields.arrivalTime,
    timeHint: fields.flightArrivalTimeHint,
    airport: fields.arrivalAirport,
  },
  car: {
    title: fields.arrival,
    iconName: TRAVEL_MODE_ICONS.car,
    date: fields.arrivalDate,
    time: fields.arrivalTime,
    timeHint: fields.carArrivalTimeHint,
  },
};

const DEPARTURE_LABELS: Readonly<Record<TravelMode, JourneyEndLabels>> = {
  flight: {
    title: fields.flightReturn,
    iconName: TRAVEL_MODE_ICONS.flight,
    date: fields.departureDate,
    time: fields.departureTime,
    timeHint: fields.flightDepartureTimeHint,
    airport: fields.departureAirport,
  },
  car: {
    title: fields.carDeparture,
    iconName: TRAVEL_MODE_ICONS.car,
    date: fields.carDepartureDate,
    time: fields.carDepartureTime,
    timeHint: fields.carDepartureTimeHint,
  },
};

/** By car on a day trip there is no accommodation to arrive at or leave from. */
const DAY_TRIP_CAR_LABELS = {
  arrival: { ...ARRIVAL_LABELS.car, timeHint: fields.carDayTripArrivalTimeHint },
  departure: {
    ...DEPARTURE_LABELS.car,
    title: fields.flightReturn,
    timeHint: fields.carDayTripDepartureTimeHint,
  },
} as const;

function getJourneyEndLabels(values: TripFormSectionProps['values']) {
  if (values.travelMode === 'car' && isFormDayTrip(values)) {
    return DAY_TRIP_CAR_LABELS;
  }
  return {
    arrival: ARRIVAL_LABELS[values.travelMode],
    departure: DEPARTURE_LABELS[values.travelMode],
  };
}

/** How the traveller gets there and back: by plane with its flights, or by car. */
export function TravelFieldset(props: TripFormSectionProps) {
  const { values, onChange } = props;
  const labels = getJourneyEndLabels(values);
  return (
    <FormSection title={es.planner.sections.travel} iconName={TRAVEL_MODE_ICONS[values.travelMode]}>
      <ChoiceGroup
        label={fields.travelMode}
        options={TRAVEL_MODE_OPTIONS}
        value={values.travelMode}
        onChange={(travelMode) => {
          onChange({ travelMode });
        }}
      />
      <JourneyEndFields
        {...props}
        fieldNames={{
          date: 'arrivalDate',
          time: 'arrivalTime',
          airport: 'arrivalAirport',
          airportCountry: 'arrivalCountryCode',
        }}
        labels={labels.arrival}
      />
      <JourneyEndFields
        {...props}
        fieldNames={{
          date: 'departureDate',
          time: 'departureTime',
          airport: 'departureAirport',
          airportCountry: 'departureCountryCode',
        }}
        labels={labels.departure}
      />
      {values.travelMode === 'flight' && <PassportControlChoice {...props} />}
    </FormSection>
  );
}
