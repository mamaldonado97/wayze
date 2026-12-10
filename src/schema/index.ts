// The trip format the AI answers in (ADR 0012): field formats, enums, ids and the v4 contracts;
// and how the travellers' stored day changes are read back (ADR 0016).
export {
  GUIDE_SECTION_TOPICS_IN_ORDER,
  guideSectionTopicEnum,
  luggageEnum,
  travelModeEnum,
  mealMomentEnum,
  priceRangeEnum,
  stopKindEnum,
  ticketRecommendationEnum,
  transferModeEnum,
  tripPaceEnum,
  type CsvEnum,
} from './enums';
export {
  COORDINATE_DECIMALS,
  LIST_SEPARATOR,
  type FieldFailureCode,
  type FieldFormat,
  type FieldWarningCode,
} from './formats';
export {
  ACCOMMODATION_ID,
  ARRIVAL_AIRPORT_ID,
  DEPARTURE_AIRPORT_ID,
  ID_NUMBER_DIGITS,
  PLACE_ID_PREFIX,
  RESTAURANT_ID_PREFIX,
  TRANSPORT_ID_PREFIX,
  TRIP_ANCHOR_IDS,
} from './ids';
export {
  SECTION_NAMES,
  UNVERIFIED_FIELDS_COLUMN,
  type CellIssueParams,
  type ColumnPresence,
  type SectionName,
} from './sectionDefinition';
export { readStoredDayChanges, toStoredDayChange, type StoredDayChange } from './storedDayChanges';
export * from './v4';
