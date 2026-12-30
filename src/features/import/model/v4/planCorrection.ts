import {
  GUIDE_FORMAT,
  PLAN_CORRECTION_FORMAT,
  PLAN_FORMAT,
  PLAN_KEYS,
  type PlanKey,
} from '../../../../schema';
import { es } from '../../../../shared/i18n';
import { fail, succeed, type Result } from '../../../../shared/lib';
import { sortIssues } from '../sortIssues';
import { isError, type ValidationIssue } from '../validationIssue';
import { extractJsonValue, splitJsonObjects } from './extractJsonValue';
import { getPlanKind } from './validatePlan';

const labels = es.importValidation.planCorrectionRequest;
const JSON_INDENT_SPACES = 2;

/** A JSON path as the AI reads it: `dias[1].paradas[3].hora_inicio`. */
export function formatJsonPath(path: readonly (string | number)[]): string {
  return path
    .map((segment, index) =>
      typeof segment === 'number' ? `[${String(segment)}]` : `${index === 0 ? '' : '.'}${segment}`,
    )
    .join('');
}

function describeIssue(issue: ValidationIssue, position: number): string {
  const location = issue.path === undefined ? '' : ` [${formatJsonPath(issue.path)}]`;
  return [
    `${String(position)}.${location} ${issue.message}`,
    issue.receivedValue === undefined
      ? undefined
      : `${labels.receivedLabel}: "${issue.receivedValue}"`,
    issue.expectedDescription === undefined
      ? undefined
      : `${labels.expectedLabel}: ${issue.expectedDescription}`,
  ]
    .filter((part) => part !== undefined)
    .join(' — ');
}

function getClosing(params: {
  readonly isCut: boolean;
  readonly needsWholeAnswer: boolean;
  readonly affectedKeys: readonly PlanKey[];
}): string {
  if (params.isCut) {
    return labels.closingTruncated;
  }
  return params.needsWholeAnswer
    ? labels.closingWholeAnswer(PLAN_FORMAT)
    : labels.closingKeys(PLAN_CORRECTION_FORMAT, params.affectedKeys);
}

function isPlanKey(segment: unknown): segment is PlanKey {
  return PLAN_KEYS.some((key) => key === segment);
}

/**
 * Text for "Copiar corrección para la IA" in v4: every error with its JSON
 * path, and the request to send back only the affected top-level keys, whole,
 * as a correction. Errors without a key (broken JSON) ask for the whole answer.
 */
export function buildPlanCorrectionMessage(issues: readonly ValidationIssue[]): string {
  const errors = sortIssues(issues.filter(isError));
  const affectedKeys = PLAN_KEYS.filter((key) =>
    errors.some(
      (issue) =>
        issue.path?.[0] === key ||
        // The missing meals need restaurants, and the notices may say the plan is unfinished.
        ((key === 'restaurantes' || key === 'avisos') && issue.code === 'DAY_WITHOUT_MEALS'),
    ),
  );
  const isCut = errors.some((issue) => issue.code === 'JSON_TRUNCATED');
  const needsWholeAnswer = errors.some((issue) => !isPlanKey(issue.path?.[0]));
  return [
    labels.intro(errors.length),
    '',
    ...errors.map((issue, index) => describeIssue(issue, index + 1)),
    '',
    getClosing({ isCut, needsWholeAnswer, affectedKeys }),
  ].join('\n');
}

/**
 * Text for "Generar prompt para corrección" on the guide: its errors, and the request to
 * send the whole guide again (it is one list), or to continue it if it was cut.
 */
export function buildGuideCorrectionMessage(issues: readonly ValidationIssue[]): string {
  const errors = sortIssues(issues.filter(isError));
  const isCut = errors.some((issue) => issue.code === 'JSON_TRUNCATED');
  return [
    labels.intro(errors.length),
    '',
    ...errors.map((issue, index) => describeIssue(issue, index + 1)),
    '',
    isCut ? labels.closingTruncated : labels.closingWholeGuide(GUIDE_FORMAT),
  ].join('\n');
}

export interface PlanCorrectionResult {
  /** The draft with the corrected keys swapped in, as a whole plan. */
  readonly text: string;
  readonly replacedKeys: readonly PlanKey[];
}

function isJsonObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Replaces, in the draft plan, only the keys the correction brings. The result
 * still has to be validated as a whole.
 */
export function applyPlanCorrection(
  draftText: string,
  correctionText: string,
): Result<PlanCorrectionResult, readonly ValidationIssue[]> {
  const correction = extractJsonValue(correctionText);
  if (!correction.ok) {
    return fail([correction.error]);
  }
  const draft = extractJsonValue(draftText);
  if (!draft.ok) {
    return fail([draft.error]);
  }
  const correctionValue = isJsonObject(correction.value) ? correction.value : {};
  const draftValue = isJsonObject(draft.value) ? draft.value : {};
  const replacedKeys = PLAN_KEYS.filter((key) => Object.hasOwn(correctionValue, key));
  const merged = {
    ...draftValue,
    ...Object.fromEntries(replacedKeys.map((key) => [key, correctionValue[key]])),
    formato: PLAN_FORMAT,
  };
  return succeed({ text: JSON.stringify(merged, null, JSON_INDENT_SPACES), replacedKeys });
}

function isCorrectionText(text: string): boolean {
  const value = extractJsonValue(text);
  return value.ok && isJsonObject(value.value) && getPlanKind(value.value) === 'correction';
}

/** Applies each correction in turn, as the AI sent them; `undefined` if one cannot be read. */
function applyCorrectionsInOrder(
  answerText: string,
  correctionTexts: readonly string[],
): PlanCorrectionResult | undefined {
  let text = answerText;
  const replacedKeys = new Set<PlanKey>();
  for (const correctionText of correctionTexts) {
    const result = applyPlanCorrection(text, correctionText);
    if (!result.ok) {
      return undefined;
    }
    text = result.value.text;
    result.value.replacedKeys.forEach((key) => replacedKeys.add(key));
  }
  return { text, replacedKeys: PLAN_KEYS.filter((key) => replacedKeys.has(key)) };
}

/**
 * What the answer box should hold after a paste, so a correction works
 * wherever it is pasted: pasted below the answer (one or more), the answer
 * with them applied; pasted alone, the saved answer with it applied.
 * Anything else stays as pasted. `replacedKeys` is empty when nothing was applied.
 */
export function resolvePastedPlanText(params: {
  readonly text: string;
  readonly savedAnswerText: string;
}): PlanCorrectionResult {
  const unchanged = { text: params.text, replacedKeys: [] };
  const [answerText, ...correctionTexts] = splitJsonObjects(params.text);
  if (answerText === undefined || isCorrectionText(answerText)) {
    const canApplyToSavedAnswer = answerText !== undefined && params.savedAnswerText.trim() !== '';
    return canApplyToSavedAnswer
      ? (applyCorrectionsInOrder(params.savedAnswerText, [answerText, ...correctionTexts]) ??
          unchanged)
      : unchanged;
  }
  if (correctionTexts.length === 0 || !correctionTexts.every(isCorrectionText)) {
    return unchanged;
  }
  return applyCorrectionsInOrder(answerText, correctionTexts) ?? unchanged;
}
