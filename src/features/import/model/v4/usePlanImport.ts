import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { PlaceSearch } from '../../../../domain/places';
import { tripRequestSchema, type ParsedTripRequest, type PlanKey } from '../../../../schema';
import { hideWarnings, type ImportValidationReport } from '../validationReport';
import { extractJsonValue } from './extractJsonValue';
import { buildIdleGapsMessage, findIdleGaps } from './idleGaps';
import { buildPlanCorrectionMessage, resolvePastedPlanText } from './planCorrection';
import { buildTripDocumentText } from './tripDocument';
import { useMissingLocations } from './useMissingLocations';
import { validatePlanText } from './validatePlan';

export interface PlanImportOptions {
  /** The trip form as saved with the trip (`solicitud`). */
  readonly requestValue: unknown;
  /** The last complete answer kept in the draft, which corrections are applied to. */
  readonly savedAnswerText: string;
  /** Called with each new complete answer, so the draft keeps it. */
  readonly onCompleteAnswer: (text: string) => void;
  /** Where to look up the places the AI could not locate. */
  readonly placeSearch: PlaceSearch;
}

/** The form, the plan and its trip, once the answer can be saved. */
function readValidAnswer(params: {
  readonly request: ParsedTripRequest | undefined;
  readonly report: ImportValidationReport | undefined;
  readonly text: string;
}) {
  const { request, report, text } = params;
  if (request === undefined || report?.trip === undefined || !report.canCreateSheet) {
    return undefined;
  }
  const plan = extractJsonValue(text);
  return plan.ok ? { request, plan: plan.value, trip: report.trip } : undefined;
}

/**
 * State of the "paste the AI's answer" step of a v4 trip: the pasted text,
 * its live validation against the form, corrections and what to save.
 */
export function usePlanImport(options: PlanImportOptions) {
  const { requestValue, savedAnswerText, onCompleteAnswer } = options;
  const [text, setText] = useState(savedAnswerText);
  const [appliedKeys, setAppliedKeys] = useState<readonly PlanKey[]>([]);
  // The last answer that could be saved, in case what the AI sends to improve it is worse.
  const [previousValidText, setPreviousValidText] = useState<string>();
  const deferredText = useDeferredValue(text);
  const request = useMemo(() => tripRequestSchema.safeParse(requestValue), [requestValue]);
  const report = useMemo(
    () =>
      deferredText.trim() === '' || !request.success
        ? undefined
        : hideWarnings(validatePlanText({ request: request.data, text: deferredText })),
    [deferredText, request],
  );
  const validAnswer = useMemo(
    () => readValidAnswer({ request: request.data, report, text: deferredText }),
    [request, report, deferredText],
  );
  const idleGaps = useMemo(
    () =>
      validAnswer === undefined
        ? []
        : findIdleGaps(validAnswer.trip, validAnswer.request.dias_sin_actividades ?? []),
    [validAnswer],
  );
  const { plan, ...locations } = useMissingLocations({
    placeSearch: options.placeSearch,
    valid: validAnswer,
  });

  // Waiting for the deferred text to catch up avoids saving a stale text right after a change.
  const shouldKeepAnswer =
    text === deferredText && report?.kind === 'fullOutput' && deferredText !== savedAnswerText;
  useEffect(() => {
    if (shouldKeepAnswer) {
      onCompleteAnswer(deferredText);
    }
  }, [shouldKeepAnswer, deferredText, onCompleteAnswer]);

  // A correction is applied as soon as it is pasted, below the answer or on its own.
  function changeText(newText: string) {
    const resolved = resolvePastedPlanText({ text: newText, savedAnswerText });
    setAppliedKeys(resolved.replacedKeys);
    setText(resolved.text);
  }

  /** Empties the box to paste the AI's correction; the saved answer is kept to apply it to. */
  function clearText() {
    if (validAnswer !== undefined) {
      setPreviousValidText(deferredText);
    }
    setAppliedKeys([]);
    setText('');
  }

  function restorePreviousAnswer() {
    setAppliedKeys([]);
    setText(previousValidText ?? '');
  }

  return {
    text,
    changeText,
    isValidating: text !== deferredText,
    report,
    hasSavedAnswer: savedAnswerText.trim() !== '',
    appliedKeys,
    clearText,
    idleGaps,
    idleGapsMessage: buildIdleGapsMessage(idleGaps),
    /** Whether there is a valid answer to go back to, and none in the box. */
    canRestorePreviousAnswer:
      previousValidText !== undefined && text === deferredText && validAnswer === undefined,
    restorePreviousAnswer,
    correctionMessage: report === undefined ? '' : buildPlanCorrectionMessage(report.issues),
    locations,
    /** The trip document to save, once the answer is valid. */
    sourceText:
      plan === undefined ? undefined : buildTripDocumentText({ request: requestValue, plan }),
  };
}
