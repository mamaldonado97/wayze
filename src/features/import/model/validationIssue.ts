import type { FieldFailureCode, FieldWarningCode, SectionName } from '../../../schema';

export type ValidationLayer = 'structure' | 'types' | 'references' | 'businessRules';
export type ValidationSeverity = 'error' | 'warning';

export const VALIDATION_LAYERS: readonly ValidationLayer[] = [
  'structure',
  'types',
  'references',
  'businessRules',
];

interface IssueCodeDefinition {
  readonly layer: ValidationLayer;
  readonly severity: ValidationSeverity;
}

function error(layer: ValidationLayer): IssueCodeDefinition {
  return { layer, severity: 'error' };
}

function warning(layer: ValidationLayer): IssueCodeDefinition {
  return { layer, severity: 'warning' };
}

/**
 * Every issue the validator can raise, with the layer that raises it and its
 * severity. Only what makes the trip unreadable or wrong is an error; a detail
 * of form is a warning, since each error costs the traveller a round with the AI.
 */
export const ISSUE_CODE_DEFINITIONS = {
  JSON_NOT_FOUND: error('structure'),
  JSON_SYNTAX_ERROR: error('structure'),
  JSON_TRUNCATED: error('structure'),
  MISSING_SECTION: error('structure'),
  UNSUPPORTED_SCHEMA_VERSION: error('structure'),

  REQUIRED_FIELD_EMPTY: error('types'),
  PLACEHOLDER_VALUE: error('types'),
  ENUM_VALUE_NOT_ALLOWED: error('types'),
  INVALID_DATE: error('types'),
  INVALID_TIME: error('types'),
  INVALID_NUMBER: error('types'),
  INVALID_COORDINATE: error('types'),
  INVALID_BOOLEAN: error('types'),
  INVALID_OPENING_HOURS: error('types'),
  INVALID_ID_FORMAT: error('types'),
  INVALID_URL: error('types'),
  INVALID_PHONE: error('types'),
  INVALID_TIME_ZONE: error('types'),
  INVALID_CURRENCY: error('types'),
  UNKNOWN_UNVERIFIED_COLUMN: warning('types'),
  JSON_TYPE_MISMATCH: error('types'),
  DAY_START_TIME_MISSING: error('types'),
  COORDINATE_PRECISION_LOW: warning('types'),
  UNVERIFIED_FIELDS_PRESENT: warning('types'),

  DUPLICATE_ID: error('references'),
  ID_SEQUENCE_GAP: warning('references'),
  REFERENCE_NOT_FOUND: error('references'),
  REFERENCE_TYPE_MISMATCH: error('references'),
  PLAN_B_NOT_COVERED: warning('references'),

  EMPTY_ITINERARY: error('businessRules'),
  DAYS_TABLE_DATES_MISMATCH: error('businessRules'),
  TIME_CHAINING_VIOLATION: error('businessRules'),
  IMPOSSIBLE_TRANSFER: error('businessRules'),
  OPENING_HOURS_DATES_MISMATCH: warning('businessRules'),
  CLOSED_ON_DATE: error('businessRules'),
  OUTSIDE_OPENING_HOURS: error('businessRules'),
  DEPARTURE_STOP_MISSING: error('businessRules'),
  DEPARTURE_TOO_LATE: error('businessRules'),
  GUIDE_SECTIONS_INCOMPLETE: error('businessRules'),
  DAY_WITHOUT_MEALS: error('businessRules'),
  // Fewer alternatives than asked is not worth another round with the AI.
  MEAL_OPTIONS_COUNT_INVALID: warning('businessRules'),
  // Only the planned restaurant has to be open; the traveller just will not pick a closed one.
  MEAL_OPTION_CLOSED: warning('businessRules'),
  MEAL_PRICE_RANGE_MIX: warning('businessRules'),
  GUIDE_TEXT_LENGTH_OUT_OF_RANGE: warning('businessRules'),
  PLAN_B_MISSING: warning('businessRules'),
} as const satisfies Record<string, IssueCodeDefinition>;

export type ValidationIssueCode = keyof typeof ISSUE_CODE_DEFINITIONS;

// Compile-time proof that every failure a field format can report is a known issue code.
type AssertSubset<Subset extends Superset, Superset> = Subset;
export type FieldIssueCode = AssertSubset<
  FieldFailureCode | FieldWarningCode | 'REQUIRED_FIELD_EMPTY',
  ValidationIssueCode
>;

export const VALIDATION_ISSUE_CODES = Object.keys(ISSUE_CODE_DEFINITIONS) as ValidationIssueCode[];

export interface ValidationIssue {
  readonly severity: ValidationSeverity;
  readonly code: ValidationIssueCode;
  /** The part of the trip it is about; absent for problems with the text as a whole. */
  readonly section?: SectionName;
  /** Row of that part in the domain trip (1 = first); the shared rules locate issues by it. */
  readonly rowNumber?: number;
  /** The field, by its name in the JSON. */
  readonly column?: string;
  /** Line of the pasted text, for broken JSON. */
  readonly lineNumber?: number;
  /** Where the value is in the pasted JSON, such as `["dias", 1, "paradas", 3, "traslado_min"]`. */
  readonly path?: readonly (string | number)[];
  readonly receivedValue?: string;
  /** In Spanish, readable by the user. */
  readonly message: string;
  readonly expectedDescription?: string;
}

export type IssueDetails = Omit<ValidationIssue, 'severity'>;

/** Builds an issue, taking its severity from the code's definition. */
export function createIssue(details: IssueDetails): ValidationIssue {
  return { ...details, severity: ISSUE_CODE_DEFINITIONS[details.code].severity };
}

export function getIssueLayer(code: ValidationIssueCode): ValidationLayer {
  return ISSUE_CODE_DEFINITIONS[code].layer;
}

export function isError(issue: ValidationIssue): boolean {
  return issue.severity === 'error';
}
