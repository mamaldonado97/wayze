import type { z } from 'zod';
import type { Trip } from '../../../../domain/trip';
import {
  deriveTrip,
  describeJsonValue,
  guideEntriesSchema,
  PLAN_CORRECTION_FORMAT,
  PLAN_FORMAT,
  PLAN_KEYS,
  planSchema,
  REQUIRED_PLAN_KEYS,
  type ParsedGuidePlace,
  type ParsedPlan,
  type ParsedTripRequest,
  type PlanKey,
  type RowPathIndex,
} from '../../../../schema';
import { es } from '../../../../shared/i18n';
import { validateBusinessRules } from '../businessRules/validateBusinessRules';
import { validateReferences } from '../validateReferences';
import { createIssue, isError, type ValidationIssue } from '../validationIssue';
import {
  buildReport,
  type ImportTextKind,
  type ImportValidationReport,
  type PipelineState,
} from '../validationReport';
import { checkPlanRecords } from './checkPlanRecords';
import { extractJsonValue } from './extractJsonValue';
import { addJsonPath, locateInJson, toJsonIssue } from './jsonIssues';

const { messages } = es.importValidation;
// The received input tells a missing key apart from one with the wrong shape.
const PARSE_OPTIONS = { reportInput: true } as const;

export interface PlanValidationInput {
  /** The trip form, already valid: the app wrote it. */
  readonly request: ParsedTripRequest;
  /** The AI's answer as a JSON value, still unchecked. */
  readonly plan: unknown;
  /** The optional guide entries (`guia`), still unchecked. */
  readonly guide?: unknown;
  /** See `deriveTrip`. */
  readonly keepsWrittenTimes?: boolean;
  /** See `BusinessRuleOptions`. */
  readonly isNewAnswer?: boolean;
}

function isJsonObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createState(): PipelineState {
  return { issues: [], layersRun: new Set(['structure']) };
}

/**
 * `formato` says whether the answer is a whole plan or a correction. Without
 * it, an answer with only some of the required keys is taken as a correction.
 */
export function getPlanKind(plan: Readonly<Record<string, unknown>>): ImportTextKind {
  if (plan.formato === PLAN_FORMAT) {
    return 'fullOutput';
  }
  if (plan.formato === PLAN_CORRECTION_FORMAT) {
    return 'correction';
  }
  const hasAllRequiredKeys = REQUIRED_PLAN_KEYS.every((key) => Object.hasOwn(plan, key));
  const hasSomeKey = PLAN_KEYS.some((key) => Object.hasOwn(plan, key));
  return !hasAllRequiredKeys && hasSomeKey ? 'correction' : 'fullOutput';
}

const KNOWN_FORMATS: readonly unknown[] = [undefined, PLAN_FORMAT, PLAN_CORRECTION_FORMAT];

function checkFormatMarker(plan: Readonly<Record<string, unknown>>): ValidationIssue[] {
  const format = plan.formato;
  if (KNOWN_FORMATS.includes(format)) {
    return [];
  }
  return [
    createIssue({
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      ...locateInJson(['formato']),
      receivedValue: describeJsonValue(format),
      message: messages.unsupportedFormat(describeJsonValue(format), PLAN_FORMAT),
    }),
  ];
}

function collectZodIssues(
  result: z.ZodSafeParseResult<unknown>,
  basePath: readonly (string | number)[] = [],
): ValidationIssue[] {
  return result.success ? [] : result.error.issues.map((issue) => toJsonIssue(issue, basePath));
}

/** Layer 3 for a correction: each key it brings is checked on its own. */
function validateCorrectionKeys(plan: Readonly<Record<string, unknown>>): ValidationIssue[] {
  const presentKeys = PLAN_KEYS.filter((key: PlanKey) => Object.hasOwn(plan, key));
  return presentKeys.flatMap((key) =>
    collectZodIssues(planSchema.shape[key].safeParse(plan[key], PARSE_OPTIONS), [key]),
  );
}

interface ParsedParts {
  readonly plan: ParsedPlan | undefined;
  readonly guide: readonly ParsedGuidePlace[] | undefined;
}

function runTypeLayer(state: PipelineState, input: PlanValidationInput): ParsedParts {
  state.layersRun.add('types');
  const plan = input.plan as Readonly<Record<string, unknown>>;
  const planResult = planSchema.safeParse(plan, PARSE_OPTIONS);
  const guideResult =
    input.guide === undefined
      ? undefined
      : guideEntriesSchema.safeParse(input.guide, PARSE_OPTIONS);
  state.issues.push(
    ...collectZodIssues(planResult),
    ...(guideResult === undefined ? [] : collectZodIssues(guideResult, ['guia'])),
    ...checkPlanRecords(plan),
  );
  return {
    plan: planResult.success ? planResult.data : undefined,
    guide: guideResult?.success === true ? guideResult.data : undefined,
  };
}

/** Points the shared rules' issues, located by rows of the trip, at the JSON. */
function locateRuleIssues(
  issues: readonly ValidationIssue[],
  rowPaths: RowPathIndex,
): ValidationIssue[] {
  return issues.map((issue) => addJsonPath(issue, rowPaths));
}

function runCrossSectionLayers(params: {
  readonly state: PipelineState;
  readonly trip: Trip;
  readonly rowPaths: RowPathIndex;
  readonly hasGuide: boolean;
  readonly keepsWrittenTimes: boolean;
  readonly isNewAnswer: boolean;
}): void {
  const { state, trip, rowPaths } = params;
  state.layersRun.add('references');
  const referenceIssues = locateRuleIssues(validateReferences(trip), rowPaths);
  state.issues.push(...referenceIssues);
  if (referenceIssues.some(isError)) {
    return;
  }
  state.layersRun.add('businessRules');
  state.issues.push(
    ...locateRuleIssues(
      validateBusinessRules(trip, {
        isGuideExpected: params.hasGuide,
        areTransfersAccepted: params.keepsWrittenTimes,
        isNewAnswer: params.isNewAnswer,
      }),
      rowPaths,
    ),
  );
}

/** Layers 3 to 5 for a complete plan: types, then the trip it derives to, then its rules. */
function validateFullPlan(state: PipelineState, input: PlanValidationInput): Trip | undefined {
  const parsed = runTypeLayer(state, input);
  if (parsed.plan === undefined || state.issues.some(isError)) {
    return undefined;
  }
  const derived = deriveTrip({
    request: input.request,
    plan: parsed.plan,
    guide: parsed.guide,
    keepsWrittenTimes: input.keepsWrittenTimes,
  });
  if (!derived.ok) {
    state.issues.push(
      ...derived.error.map((failure) =>
        createIssue({
          code: 'DAY_START_TIME_MISSING',
          ...locateInJson(failure.path),
          message: messages.dayStartTimeMissing(failure.date),
        }),
      ),
    );
    return undefined;
  }
  runCrossSectionLayers({
    state,
    trip: derived.value.trip,
    rowPaths: derived.value.rowPaths,
    hasGuide: parsed.guide !== undefined,
    keepsWrittenTimes: input.keepsWrittenTimes ?? false,
    isNewAnswer: input.isNewAnswer ?? false,
  });
  return derived.value.trip;
}

/**
 * Validates the AI's v4 answer for the trip in the form. A correction (only
 * some keys) goes through the type layer; the whole plan is checked once it
 * is merged into the draft.
 */
export function validatePlanValue(input: PlanValidationInput): ImportValidationReport {
  const state = createState();
  if (!isJsonObject(input.plan)) {
    state.issues.push(
      createIssue({
        code: 'JSON_TYPE_MISMATCH',
        expectedDescription: es.jsonFormats.object,
        message: messages.jsonTypeMismatch('plan'),
      }),
    );
    return buildReport({ kind: 'fullOutput', state, trip: undefined });
  }
  const kind = getPlanKind(input.plan);
  state.issues.push(...checkFormatMarker(input.plan));
  if (state.issues.length > 0) {
    return buildReport({ kind, state, trip: undefined });
  }
  if (kind === 'correction') {
    state.layersRun.add('types');
    state.issues.push(...validateCorrectionKeys(input.plan), ...checkPlanRecords(input.plan));
    return buildReport({ kind, state, trip: undefined });
  }
  const trip = validateFullPlan(state, input);
  return buildReport({ kind, state, trip });
}

/**
 * Validates a trip already saved. One imported when the AI's arrival time and
 * transfers were taken as written, and whose plan does not fit the corrected
 * ones, keeps the AI's: otherwise the trip could not be opened any more.
 */
export function validateSavedPlan(input: PlanValidationInput): ImportValidationReport {
  const report = validatePlanValue(input);
  if (report.trip !== undefined) {
    return report;
  }
  const plan = { request: input.request, plan: input.plan };
  const needsWrittenTimes =
    validatePlanValue(plan).trip === undefined &&
    validatePlanValue({ ...plan, keepsWrittenTimes: true }).trip !== undefined;
  return needsWrittenTimes ? validatePlanValue({ ...input, keepsWrittenTimes: true }) : report;
}

/** Validates the text pasted from the AI: finds its JSON, then validates it as a plan. */
export function validatePlanText(params: {
  readonly request: ParsedTripRequest;
  readonly text: string;
}): ImportValidationReport {
  const extraction = extractJsonValue(params.text);
  if (!extraction.ok) {
    const state = createState();
    state.issues.push(extraction.error);
    return buildReport({ kind: 'fullOutput', state, trip: undefined });
  }
  return validatePlanValue({
    request: params.request,
    plan: extraction.value,
    isNewAnswer: true,
  });
}
