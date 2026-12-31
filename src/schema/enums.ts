import type { Weekday } from '../domain/schedule';
import type {
  BestTimeOfDay,
  GuideSectionTopic,
  LuggageKind,
  MealMoment,
  NoticeKind,
  PlaceCategory,
  PracticalInfoCategory,
  PriceRange,
  ReservationPolicy,
  StopKind,
  TicketRecommendation,
  TransferMode,
  TransportKind,
  Terrain,
  TravelMode,
  TripPace,
} from '../domain/trip';
import { es } from '../shared/i18n';
import { fail, succeed } from '../shared/lib';
import type { FieldFormat } from './formats';

export interface CsvEnum<DomainValue extends string> {
  /** Values exactly as the prompt writes them, in the prompt's order. */
  readonly csvValues: readonly string[];
  readonly format: FieldFormat<DomainValue>;
}

/**
 * Builds a two-way mapping between the Spanish CSV values and the English
 * domain values. Keying by domain value makes the compiler demand every case.
 */
export function defineCsvEnum<DomainValue extends string>(
  csvValueByDomainValue: Readonly<Record<DomainValue, string>>,
): CsvEnum<DomainValue> {
  const entries = Object.entries(csvValueByDomainValue) as [DomainValue, string][];
  const domainValueByCsvValue = new Map(entries.map(([domainValue, csv]) => [csv, domainValue]));
  const csvValues = entries.map(([, csvValue]) => csvValue);
  return {
    csvValues,
    format: {
      parse: (text) => {
        const domainValue = domainValueByCsvValue.get(text);
        return domainValue === undefined ? fail('ENUM_VALUE_NOT_ALLOWED') : succeed(domainValue);
      },
      serialize: (value) => csvValueByDomainValue[value],
      expectedDescription: es.formats.oneOf(csvValues),
    },
  };
}

export const travelModeEnum = defineCsvEnum<TravelMode>({
  flight: 'avión',
  car: 'coche',
});

export const luggageEnum = defineCsvEnum<LuggageKind>({
  carryOnOnly: 'solo mano',
  checkedBag: 'maleta facturada',
});

export const terrainEnum = defineCsvEnum<Terrain>({
  flat: 'llano',
  hilly: 'cuestas',
});

export const tripPaceEnum = defineCsvEnum<TripPace>({
  relaxed: 'relajado',
  normal: 'normal',
  active: 'activo',
});

export const weekdayEnum = defineCsvEnum<Weekday>({
  monday: 'lunes',
  tuesday: 'martes',
  wednesday: 'miércoles',
  thursday: 'jueves',
  friday: 'viernes',
  saturday: 'sábado',
  sunday: 'domingo',
});

export const placeCategoryEnum = defineCsvEnum<PlaceCategory>({
  monument: 'monumento',
  viewpoint: 'mirador',
  neighborhood: 'barrio',
  square: 'plaza',
  museum: 'museo',
  market: 'mercado',
  event: 'evento',
  park: 'parque',
  church: 'iglesia',
  other: 'otro',
});

export const ticketRecommendationEnum = defineCsvEnum<TicketRecommendation>({
  pay: 'pagar',
  exteriorOnly: 'exterior',
  free: 'gratis',
});

export const bestTimeOfDayEnum = defineCsvEnum<BestTimeOfDay>({
  morning: 'mañana',
  midday: 'mediodia',
  afternoon: 'tarde',
  sunset: 'atardecer',
  night: 'noche',
  anytime: 'cualquiera',
});

/** The five guide sections, in the fixed order the prompt requires. */
export const guideSectionTopicEnum = defineCsvEnum<GuideSectionTopic>({
  whatYouSee: 'Qué estás viendo',
  history: 'Un poco de historia',
  lookCloser: 'Fíjate en',
  curiosity: 'Curiosidad',
  guideTip: 'Consejo del guía',
});

export const GUIDE_SECTION_TOPICS_IN_ORDER: readonly GuideSectionTopic[] = [
  'whatYouSee',
  'history',
  'lookCloser',
  'curiosity',
  'guideTip',
];

export const mealMomentEnum = defineCsvEnum<MealMoment>({
  breakfast: 'desayuno',
  lunch: 'comida',
  dinner: 'cena',
  snack: 'merienda',
});

export const priceRangeEnum = defineCsvEnum<PriceRange>({
  budget: 'economica',
  midRange: 'media',
  upscale: 'alta',
});

export const reservationPolicyEnum = defineCsvEnum<ReservationPolicy>({
  required: 'obligatoria',
  recommended: 'recomendada',
  notNeeded: 'no',
});

export const stopKindEnum = defineCsvEnum<StopKind>({
  arrival: 'llegada',
  activity: 'actividad',
  meal: 'comida',
  accommodation: 'alojamiento',
  departure: 'salida',
});

export const transferModeEnum = defineCsvEnum<TransferMode>({
  walk: 'a pie',
  metro: 'metro',
  tram: 'tranvía',
  bus: 'autobús',
  train: 'tren',
  funicular: 'funicular',
  ferry: 'ferry',
  taxi: 'taxi/VTC',
  car: 'coche',
  none: 'ninguno',
});

export const transportKindEnum = defineCsvEnum<TransportKind>({
  airportToCenter: 'aeropuerto-centro',
  metro: 'metro',
  tram: 'tranvía',
  bus: 'autobús',
  train: 'tren',
  taxi: 'taxi/VTC',
  ticket: 'billete',
  travelCard: 'tarjeta',
  touristPass: 'pase turístico',
});

export const practicalInfoCategoryEnum = defineCsvEnum<PracticalInfoCategory>({
  safety: 'seguridad',
  tipping: 'propinas',
  plugs: 'enchufes',
  emergencies: 'emergencias',
  footwear: 'calzado',
  transport: 'transporte',
  other: 'otro',
});

export const noticeKindEnum = defineCsvEnum<NoticeKind>({
  reserve: 'reservar',
  contradiction: 'contradiccion',
  unverified: 'sin_verificar',
  tip: 'consejo',
});
