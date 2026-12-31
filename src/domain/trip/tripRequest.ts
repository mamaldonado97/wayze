import type { IsoDate, LocalDateTime } from '../schedule';
import type { Coordinates, LuggageKind, TripPace } from './trip';

/** A flight as the traveller enters it in the trip form. */
export interface PlannedFlight {
  readonly dateTime: LocalDateTime;
  readonly airport: string;
}

/** Arriving at or leaving the accommodation by car, as entered in the trip form. */
export interface PlannedDrive {
  readonly dateTime: LocalDateTime;
}

/** How the traveller gets there and back. */
export type PlannedTravel =
  | {
      readonly mode: 'flight';
      readonly arrival: PlannedFlight;
      readonly departure: PlannedFlight;
    }
  | {
      readonly mode: 'car';
      readonly arrival: PlannedDrive;
      readonly departure: PlannedDrive;
    };

/**
 * What the traveller asks for in the trip form. It becomes the variables of
 * the prompt and the part of the trip the AI no longer has to repeat.
 */
export interface TripRequest {
  readonly destination: string;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  readonly travelerCount: number;
  readonly luggage: LuggageKind;
  /**
   * Whether the flight back goes through passport control. `undefined` by car
   * and in trips planned before the form asked for it.
   */
  readonly hasPassportControl: boolean | undefined;
  readonly travel: PlannedTravel;
  /** `undefined` on a day trip (`isDayTrip`), which has no accommodation. */
  readonly accommodationAddress: string | undefined;
  /**
   * On a day trip by car, where the traveller arrives and leaves the car
   * (`getTripBase`); `undefined` lets the AI choose a car park.
   */
  readonly startingPointAddress: string | undefined;
  /**
   * Where the base (`getTripBase`) is, when its address was picked from the
   * address suggestions; otherwise the AI places it.
   */
  readonly baseCoordinates: Coordinates | undefined;
  readonly pace: TripPace;
  /** Dates with nothing planned but arriving, leaving or resting. */
  readonly restDates: readonly IsoDate[];
  readonly mustSee: string | undefined;
  readonly avoid: string | undefined;
  readonly interests: string | undefined;
  readonly includesDayTrips: boolean;
  readonly diet: string | undefined;
  /** When paying for a ticket is worth it, in the traveller's words. */
  readonly ticketPolicy: string | undefined;
  /** The day the prompt was made; also the trip's verification date. */
  readonly createdOn: IsoDate;
}
