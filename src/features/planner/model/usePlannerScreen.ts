import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getLocalDateTimeInZone, type IsoDate } from '../../../domain/schedule';
import type { PlannerDraftRecord } from '../../../infrastructure/storage';
import { serializeTripRequest, toTripRequest, tripRequestSchema } from '../../../schema';
import { getDeviceTimeZone } from '../../../shared/lib';
import { useImportDraftStore } from '../../import';
import { buildTripPrompt } from './prompt/buildTripPrompt';
import {
  applyTripFormChanges,
  createEmptyTripForm,
  dropChangedFieldErrors,
  readTripFormValues,
  validateTripForm,
  type TripFormErrors,
  type TripFormValues,
} from './tripForm';

export const PLANNER_STEPS = ['form', 'prompt', 'answer'] as const;
export type PlannerStep = (typeof PLANNER_STEPS)[number];

export interface PlannerState {
  readonly step: PlannerStep;
  readonly form: TripFormValues;
  /** The form as saved with the trip, fixed when the prompt was prepared. */
  readonly requestValue: unknown;
  readonly answerText: string;
}

const PLANNER_DRAFT_QUERY_KEY = ['plannerDraft'] as const;

function isPlannerStep(step: string): step is PlannerStep {
  return PLANNER_STEPS.some((plannerStep) => plannerStep === step);
}

function createEmptyPlannerState(): PlannerState {
  return { step: 'form', form: createEmptyTripForm(), requestValue: undefined, answerText: '' };
}

function readPlannerState(draft: PlannerDraftRecord | undefined): PlannerState {
  if (draft === undefined) {
    return createEmptyPlannerState();
  }
  const hasRequest = tripRequestSchema.safeParse(draft.request).success;
  const step = isPlannerStep(draft.step) && hasRequest ? draft.step : 'form';
  return {
    step,
    form: readTripFormValues(draft.form),
    requestValue: hasRequest ? draft.request : undefined,
    answerText: draft.answerText,
  };
}

/**
 * Whether the planner holds a trip already under way: past the form, or with
 * something typed in it. Opening the planner saves a draft even when empty.
 */
export function hasPlannerProgress(state: PlannerState): boolean {
  const emptyForm = createEmptyTripForm();
  const fields = Object.keys(emptyForm) as (keyof TripFormValues)[];
  const isFormEmpty = fields.every(
    (field) => JSON.stringify(state.form[field]) === JSON.stringify(emptyForm[field]),
  );
  return state.step !== 'form' || !isFormEmpty;
}

/**
 * Whether a step can be opened: the form always; the prompt and the answer
 * once a prompt was prepared, so an answer can be pasted from any step.
 */
export function canOpenPlannerStep(state: PlannerState, step: PlannerStep): boolean {
  return step === 'form' || state.requestValue !== undefined;
}

/** Today in the traveller's own calendar: the trip's verification date. */
function getToday(): IsoDate {
  return getLocalDateTimeInZone(new Date(), getDeviceTimeZone()).date;
}

function buildPrompt(requestValue: unknown): string {
  const request = tripRequestSchema.safeParse(requestValue);
  return request.success ? buildTripPrompt(toTripRequest(request.data)) : '';
}

/** The planner draft saved on this device, loaded once before the planner starts. */
export function usePlannerDraft() {
  const store = useImportDraftStore();
  return useQuery({
    queryKey: PLANNER_DRAFT_QUERY_KEY,
    queryFn: async () => (await store.loadPlannerDraft()) ?? null,
    // The planner keeps its own state once started; a refetch must not reset it.
    staleTime: Number.POSITIVE_INFINITY,
    // Dropped as soon as the planner closes: the next visit must read the draft as it was
    // last saved (or reset, or deleted with the saved trip), not the one loaded on this visit.
    gcTime: 0,
  });
}

/**
 * The three steps of planning a trip: the form, the prompt made from it and
 * the AI's answer. Every change is kept as a draft on this device.
 */
export function usePlannerScreen(initialDraft: PlannerDraftRecord | undefined) {
  const store = useImportDraftStore();
  const [state, setState] = useState(() => readPlannerState(initialDraft));
  const [formErrors, setFormErrors] = useState<TripFormErrors>({});
  const prompt = useMemo(() => buildPrompt(state.requestValue), [state.requestValue]);

  useEffect(() => {
    void store.savePlannerDraft({
      step: state.step,
      form: state.form,
      request: state.requestValue,
      answerText: state.answerText,
    });
  }, [store, state]);

  function changeForm(changes: Partial<TripFormValues>) {
    const values = applyTripFormChanges(state.form, changes);
    setState((current) => ({ ...current, form: applyTripFormChanges(current.form, changes) }));
    setFormErrors((errors) =>
      dropChangedFieldErrors({ errors, previousValues: state.form, values }),
    );
  }

  function submitForm(): boolean {
    const result = validateTripForm(state.form, getToday());
    if (!result.ok) {
      setFormErrors(result.error);
      return false;
    }
    setFormErrors({});
    setState((current) => ({
      ...current,
      step: 'prompt',
      requestValue: serializeTripRequest(result.value),
    }));
    return true;
  }

  const keepAnswer = useCallback((answerText: string) => {
    setState((current) => ({ ...current, answerText }));
  }, []);

  function goToStep(step: PlannerStep) {
    setState((current) => (canOpenPlannerStep(current, step) ? { ...current, step } : current));
  }

  /**
   * Leaving with "back" or "Cancelar": the prompt and the answer are dropped,
   * the form stays filled in to prepare the prompt again. Saved right away,
   * since the planner closes before its effects run.
   */
  function keepOnlyForm() {
    const formOnly: PlannerState = {
      step: 'form',
      form: state.form,
      requestValue: undefined,
      answerText: '',
    };
    setState(formOnly);
    void store.savePlannerDraft({
      step: formOnly.step,
      form: formOnly.form,
      request: formOnly.requestValue,
      answerText: formOnly.answerText,
    });
  }

  /** Drops the trip left half planned and starts with an empty form. */
  function startOver() {
    setState(createEmptyPlannerState());
    setFormErrors({});
  }

  return {
    ...state,
    hasProgress: hasPlannerProgress(state),
    canOpenStep: (step: PlannerStep) => canOpenPlannerStep(state, step),
    formErrors,
    prompt,
    changeForm,
    submitForm,
    keepAnswer,
    goToStep,
    keepOnlyForm,
    startOver,
  };
}
