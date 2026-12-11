import { describeJsonValue, GUIDE_FORMAT } from '../../../../schema';
import { es } from '../../../../shared/i18n';
import { createIssue, type ValidationIssue } from '../validationIssue';
import { buildReport, type ImportValidationReport } from '../validationReport';
import { extractJsonValue } from './extractJsonValue';
import { locateInJson } from './jsonIssues';
import { buildTripDocumentText, readTripDocument } from './tripDocument';
import { validateSavedPlan } from './validatePlan';

const { messages } = es.importValidation;

function isJsonObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function reportOnly(issue: ValidationIssue): ImportValidationReport {
  return buildReport({
    kind: 'fullOutput',
    state: { issues: [issue], layersRun: new Set(['structure']) },
    trip: undefined,
  });
}

/**
 * The guide entries of the AI's answer: its `guia` list, or the answer
 * itself if it is the bare list. An answer to another prompt is an issue.
 */
function readGuideEntries(answer: unknown): { entries: unknown } | { issue: ValidationIssue } {
  if (Array.isArray(answer)) {
    return { entries: answer };
  }
  if (!isJsonObject(answer)) {
    return {
      issue: createIssue({
        code: 'JSON_TYPE_MISMATCH',
        expectedDescription: es.jsonFormats.object,
        message: messages.jsonTypeMismatch('guia'),
      }),
    };
  }
  if (answer.formato !== undefined && answer.formato !== GUIDE_FORMAT) {
    return {
      issue: createIssue({
        code: 'UNSUPPORTED_SCHEMA_VERSION',
        ...locateInJson(['formato']),
        receivedValue: describeJsonValue(answer.formato),
        message: messages.unsupportedFormat(describeJsonValue(answer.formato), GUIDE_FORMAT),
      }),
    };
  }
  return { entries: answer.guia };
}

/** What the guide answer adds to a saved trip, once it is valid. */
export interface GuideValidation {
  readonly report: ImportValidationReport;
  /** The trip's new `sourceText`, with the guide; only when the guide is valid. */
  readonly sourceText: string | undefined;
}

/**
 * Validates the AI's answer to the guide prompt against the saved trip: the
 * whole trip is validated again with the guide in it, so every place has its
 * sections and every id exists.
 */
export function validateGuideText(params: {
  readonly tripSourceText: string;
  readonly text: string;
}): GuideValidation {
  const parts = readTripDocument(params.tripSourceText);
  const answer = extractJsonValue(params.text);
  if (parts === undefined || !answer.ok) {
    const issue = answer.ok
      ? createIssue({ code: 'JSON_NOT_FOUND', message: messages.jsonNotFound })
      : answer.error;
    return { report: reportOnly(issue), sourceText: undefined };
  }
  const guide = readGuideEntries(answer.value);
  if ('issue' in guide) {
    return { report: reportOnly(guide.issue), sourceText: undefined };
  }
  if (guide.entries === undefined) {
    return {
      report: reportOnly(
        createIssue({
          code: 'MISSING_SECTION',
          ...locateInJson(['guia']),
          message: messages.missingSection('guia'),
        }),
      ),
      sourceText: undefined,
    };
  }
  const report = validateSavedPlan({
    request: parts.request,
    plan: parts.plan,
    guide: guide.entries,
  });
  return {
    report,
    sourceText:
      report.trip === undefined
        ? undefined
        : buildTripDocumentText({
            request: parts.requestValue,
            plan: parts.plan,
            guide: guide.entries,
          }),
  };
}
