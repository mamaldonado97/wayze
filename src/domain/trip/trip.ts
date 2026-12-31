import type {
  IsoDate,
  LocalDateTime,
  MinutesOfDay,
  OpeningHoursByDate,
  Weekday,
} from '../schedule';

export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

export type TravelMode = 'flight' | 'car';
export type LuggageKind = 'carryOnOnly' | 'checkedBag';
export type TripPace = 'relaxed' | 'normal' | 'active';

/** Whether walking the destination means slopes and steps, which make every walk slower. */
export type Terrain = 'flat' | 'hilly';
export type PlaceCategory =
  | 'monument'
  | 'viewpoint'
  | 'neighborhood'
  | 'square'
  | 'museum'
  | 'market'
  | 'event'
  | 'park'
  | 'church'
  | 'other';
export type TicketRecommendation = 'pay' | 'exteriorOnly' | 'free';
export type BestTimeOfDay = 'morning' | 'midday' | 'afternoon' | 'sunset' | 'night' | 'anytime';
export type GuideSectionTopic = 'whatYouSee' | 'history' | 'lookCloser' | 'curiosity' | 'guideTip';
export type MealMoment = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type PriceRange = 'budget' | 'midRange' | 'upscale';
export type ReservationPolicy = 'required' | 'recommended' | 'notNeeded';
export type StopKind = 'arrival' | 'activity' | 'meal' | 'accommodation' | 'departure';
/** `car` is the travellers' own: unlike a taxi, it stays where it was parked. */
export type TransferMode =
  'walk' | 'metro' | 'tram' | 'bus' | 'train' | 'funicular' | 'ferry' | 'taxi' | 'car' | 'none';
export type TransportKind =
  | 'airportToCenter'
  | 'metro'
  | 'tram'
  | 'bus'
  | 'train'
  | 'taxi'
  | 'ticket'
  | 'travelCard'
  | 'touristPass';
export type PracticalInfoCategory =
  'safety' | 'tipping' | 'plugs' | 'emergencies' | 'footwear' | 'transport' | 'other';
export type NoticeKind = 'reserve' | 'contradiction' | 'unverified' | 'tip';

/** Special `ref_id` values that point at the trip itself instead of a place or restaurant. */
export type TripAnchorId = 'ALOJAMIENTO' | 'AEROPUERTO_LLEGADA' | 'AEROPUERTO_SALIDA';

export interface TripMeta {
  readonly schemaVersion: string;
  readonly destination: string;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  readonly generatedOn: IsoDate;
}

export interface FlightEndpoint {
  readonly dateTime: LocalDateTime;
  readonly airport: string;
  readonly terminal: string | undefined;
  /** Where the airport is, to show it on the map; `undefined` if the AI did not say. */
  readonly coordinates: Coordinates | undefined;
}

/** Arriving or leaving by car: it happens at the accommodation. */
export interface DriveEndpoint {
  readonly dateTime: LocalDateTime;
}

/**
 * How travellers get there and back. By plane the `llegada` and `salida`
 * stops are at the airports; by car they are at the accommodation.
 */
export type TripTravel =
  | {
      readonly mode: 'flight';
      readonly arrival: FlightEndpoint;
      readonly departure: FlightEndpoint;
      readonly airportBufferMinutes: number;
    }
  | {
      readonly mode: 'car';
      readonly arrival: DriveEndpoint;
      readonly departure: DriveEndpoint;
    };

export interface TripOverview {
  readonly destination: string;
  readonly country: string;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  readonly travelerCount: number;
  readonly luggage: LuggageKind;
  /**
   * `undefined` on a day trip, which has no accommodation. Driving there, the
   * `ALOJAMIENTO` anchor then stands for the starting point or the car park
   * (`getTripBase`).
   */
  readonly accommodationAddress: string | undefined;
  /** On a day trip by car, where the traveller said they arrive; see `getTripBase`. */
  readonly startingPointAddress: string | undefined;
  /** Where the trip's base is (`getTripBase`); approximate if the AI could not say. */
  readonly accommodationCoordinates: Coordinates;
  readonly travel: TripTravel;
  readonly pace: TripPace;
  /** `flat` when the AI did not say. */
  readonly terrain: Terrain;
  readonly currency: string;
  /**
   * How many units of `currency` one euro buys, to show prices in euros too;
   * `undefined` in a trip in euros or when nobody has said.
   */
  readonly unitsPerEuro: number | undefined;
  readonly timeZone: string;
  readonly language: string;
  readonly notes: string | undefined;
}

export interface TripDay {
  readonly date: IsoDate;
  readonly weekday: Weekday;
  readonly isHoliday: boolean;
  readonly events: string | undefined;
  /** `undefined` during polar day or night. */
  readonly sunrise: MinutesOfDay | undefined;
  readonly sunset: MinutesOfDay | undefined;
  readonly notes: string | undefined;
}

/** Fields shared by places and restaurants, which carry their own verification trail. */
export interface VerifiedLocation {
  readonly id: string;
  readonly name: string;
  readonly description: string | undefined;
  readonly address: string | undefined;
  /** `undefined` if neither the AI nor the app could locate it: it is left off the map. */
  readonly coordinates: Coordinates | undefined;
  readonly googleMapsUrl: string | undefined;
  readonly openingHours: OpeningHoursByDate | undefined;
  readonly sourceUrl: string | undefined;
  readonly verifiedOn: IsoDate;
  /** Column names (as in the CSV) the AI could not verify and left empty. */
  readonly unverifiedFields: readonly string[];
}

export interface Place extends VerifiedLocation {
  readonly category: PlaceCategory;
  readonly temporaryClosure: string | undefined;
  readonly isIndoor: boolean;
  readonly adultPrice: number | undefined;
  readonly requiresReservation: boolean | undefined;
  readonly ticketsUrl: string | undefined;
  /** Minutes between booking slots, counted from the hour; `undefined` without slots. */
  readonly entrySlotMinutes: number | undefined;
  readonly recommendation: TicketRecommendation;
  readonly recommendationReason: string | undefined;
  readonly durationMinutes: number;
  readonly bestTime: BestTimeOfDay | undefined;
  /** One the travellers should not miss: never suggested for skipping. */
  readonly isMustSee: boolean;
}

export interface GuideSection {
  readonly placeId: string;
  readonly order: number;
  readonly topic: GuideSectionTopic;
  readonly text: string;
}

export interface Restaurant extends VerifiedLocation {
  readonly mealMoment: MealMoment;
  readonly cuisine: string | undefined;
  readonly priceRange: PriceRange | undefined;
  readonly recommendedDish: string | undefined;
  readonly phone: string | undefined;
  readonly minimumPricePerPerson: number | undefined;
  readonly maximumPricePerPerson: number | undefined;
  readonly reservation: ReservationPolicy | undefined;
  readonly reservationUrl: string | undefined;
}

/** The leg from one stop to the next one. */
export interface Transfer {
  readonly mode: TransferMode;
  readonly minutes: number;
  readonly distanceMeters: number;
  readonly costPerPerson: number;
  readonly detail: string | undefined;
  /**
   * Worked out by the app (a stop in between was skipped, or a meal
   * moved to another restaurant), not by the AI:
   * shown with «≈».
   */
  readonly isEstimated: boolean;
}

export interface ItineraryStop {
  readonly dayNumber: number;
  readonly date: IsoDate;
  readonly order: number;
  readonly startTime: MinutesOfDay;
  readonly endTime: MinutesOfDay;
  readonly durationMinutes: number;
  readonly kind: StopKind;
  /** A place id, a restaurant id (the main meal option) or a {@link TripAnchorId}. */
  readonly refId: string;
  readonly title: string;
  readonly mealOptionIds: readonly string[];
  readonly rainPlanPlaceId: string | undefined;
  readonly transferToNext: Transfer;
  readonly notes: string | undefined;
}

export interface TransportOption {
  readonly id: string;
  readonly kind: TransportKind;
  /** What a card or pass is called, as travellers have to ask for it. */
  readonly name: string | undefined;
  /** Where to buy or collect a card or pass. */
  readonly whereToGet: string | undefined;
  readonly description: string;
  readonly price: number | undefined;
  readonly schedule: string | undefined;
  readonly isRecommended: boolean;
  readonly url: string | undefined;
  readonly sourceUrl: string | undefined;
}

export interface PracticalInfo {
  readonly category: PracticalInfoCategory;
  readonly fact: string;
  readonly sourceUrl: string | undefined;
}

export interface TripNotice {
  readonly kind: NoticeKind;
  readonly message: string;
  readonly refId: string | undefined;
}

/** A complete trip, as produced by the v3 prompt. */
export interface Trip {
  readonly meta: TripMeta;
  readonly overview: TripOverview;
  readonly days: readonly TripDay[];
  readonly places: readonly Place[];
  readonly guideSections: readonly GuideSection[];
  readonly restaurants: readonly Restaurant[];
  readonly itinerary: readonly ItineraryStop[];
  readonly transportOptions: readonly TransportOption[];
  readonly practicalInfo: readonly PracticalInfo[];
  readonly notices: readonly TripNotice[];
}
