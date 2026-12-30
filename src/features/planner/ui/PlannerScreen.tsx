import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { PlannerDraftRecord } from '../../../infrastructure/storage';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Button, CopyPromptStep, LoadingState, ScreenHeader } from '../../../shared/ui';
import { PlanImportPanel, useImportDraftStore } from '../../import';
import { usePlaceSearch } from '../model/PlaceSearchContext';
import { usePlannerDraft, usePlannerScreen, type PlannerStep } from '../model/usePlannerScreen';
import { PlannerSteps } from './PlannerSteps';
import { StartOverConfirmation } from './StartOverConfirmation';
import { TripForm } from './TripForm';
import styles from './planner.module.css';

/** "Nuevo viaje": the trip form, the prompt for the AI and its answer, kept as a draft. */
export function PlannerScreen() {
  const draftQuery = usePlannerDraft();
  if (draftQuery.isPending) {
    return <LoadingState />;
  }
  // The planner starts from the saved draft, so it is only mounted once the draft is known.
  return <Planner initialDraft={draftQuery.data ?? undefined} />;
}

function StepHeading({ step }: { readonly step: PlannerStep }) {
  return <h2 className={styles.stepTitle}>{es.planner.steps[step]}</h2>;
}

function Planner({ initialDraft }: { readonly initialDraft: PlannerDraftRecord | undefined }) {
  const planner = usePlannerScreen(initialDraft);
  const store = useImportDraftStore();
  const placeSearch = usePlaceSearch();
  const navigate = useNavigate();
  const [isConfirmingStartOver, setIsConfirmingStartOver] = useState(false);

  // Cancelling leaves the planner like going back: only the filled-in form is kept.
  function leave() {
    planner.keepOnlyForm();
    void navigate(routes.home());
  }

  async function finish(tripId: string) {
    await store.deletePlannerDraft();
    await navigate(routes.trip(tripId));
  }

  return (
    <main className={styles.page}>
      <ScreenHeader
        title={es.planner.title}
        backTo={routes.home()}
        onBack={planner.keepOnlyForm}
        actions={
          planner.hasProgress && (
            <Button
              variant="ghost"
              aria-expanded={isConfirmingStartOver}
              onClick={() => {
                setIsConfirmingStartOver(true);
              }}
            >
              {es.planner.startOver}
            </Button>
          )
        }
      />
      {isConfirmingStartOver && planner.hasProgress && (
        <StartOverConfirmation
          onConfirm={() => {
            planner.startOver();
            setIsConfirmingStartOver(false);
          }}
          onCancel={() => {
            setIsConfirmingStartOver(false);
          }}
        />
      )}
      <PlannerSteps
        currentStep={planner.step}
        canOpenStep={planner.canOpenStep}
        onOpenStep={planner.goToStep}
      />
      <StepHeading step={planner.step} />
      {planner.step === 'form' && (
        <TripForm
          values={planner.form}
          errors={planner.formErrors}
          onChange={planner.changeForm}
          onSubmit={planner.submitForm}
        />
      )}
      {planner.step === 'prompt' && (
        <CopyPromptStep
          intro={es.planner.promptIntro}
          tips={es.planner.promptTips}
          prompt={planner.prompt}
          onEnterAnswer={() => {
            planner.goToStep('answer');
          }}
          onCancel={leave}
        />
      )}
      {planner.step === 'answer' && (
        <>
          <PlanImportPanel
            requestValue={planner.requestValue}
            savedAnswerText={planner.answerText}
            onCompleteAnswer={planner.keepAnswer}
            placeSearch={placeSearch}
            onSaved={(tripId) => void finish(tripId)}
            onCancel={leave}
          />
        </>
      )}
    </main>
  );
}
