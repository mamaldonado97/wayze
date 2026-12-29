// The v4 format: JSON written by the AI from a prompt the app generates (ADR 0012).
export {
  deriveTrip,
  V4_SCHEMA_VERSION,
  type DayStartTimeMissing,
  type DerivationInput,
  type DerivedTrip,
  type JsonPath,
  type RowPathIndex,
} from './deriveTrip';
export {
  GUIDE_FORMAT,
  GUIDE_SECTIONS_PER_PLACE,
  guideEntriesSchema,
  type ParsedGuidePlace,
} from './guideContract';
export {
  describeJsonValue,
  type JsonFieldIssueParams,
  type JsonFieldMap,
  type JsonRecordDefinition,
} from './jsonRecord';
export { isEmptyJsonValue } from './jsonFormats';
export {
  PLAN_CORRECTION_FORMAT,
  PLAN_FORMAT,
  PLAN_KEYS,
  planPlaceRecord,
  planRestaurantRecord,
  planDayRecord,
  planNoticeRecord,
  planPracticalInfoRecord,
  planSchema,
  planStopRecord,
  planTransportRecord,
  planTripRecord,
  REQUIRED_PLAN_KEYS,
  type ParsedPlan,
  type PlanKey,
} from './planContract';
export {
  serializeTripRequest,
  toTripRequest,
  tripRequestSchema,
  type ParsedTripRequest,
} from './requestContract';
export {
  readSavedDestination,
  serializeTripDocument,
  TRIP_DOCUMENT_FORMAT,
  tripDocumentEnvelopeSchema,
  type TripDocument,
} from './tripDocument';
