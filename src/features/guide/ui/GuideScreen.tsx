import { useNavigate } from 'react-router';
import { canReplaceTripContent, type StoredTrip } from '../../../domain/trip';
import type { GuideDraftRecord } from '../../../infrastructure/storage';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { CopyPromptStep, EmptyState, LoadingState, ScreenHeader } from '../../../shared/ui';
import { GuideImportPanel } from '../../import';
import { useCurrentTrip } from '../../trips';
import { GUIDE_STEPS, useGuideDraft, useGuideScreen } from '../model/useGuideScreen';
import styles from './guide.module.css';

/** "Guía de los lugares": the prompt for the AI and its answer, added to the saved trip. */
export function GuideScreen() {
  const currentTrip = useCurrentTrip();
  // The guide covers every place of the plan, also the stops the travellers skipped.
  const storedTrip: StoredTrip = { ...currentTrip, trip: currentTrip.plannedTrip };
  const draftQuery = useGuideDraft(storedTrip.tripId);
  const backTo = routes.summary(storedTrip.tripId);
  if (!canReplaceTripContent(storedTrip.storage)) {
    return (
      <div className={styles.screen}>
        <ScreenHeader title={es.guide.title} backTo={backTo} />
        <EmptyState message={es.guide.notAllowed} />
      </div>
    );
  }
  if (draftQuery.isPending) {
    return <LoadingState />;
  }
  // The screen starts from the saved draft, so it is only mounted once the draft is known.
  return <GuideSteps storedTrip={storedTrip} initialDraft={draftQuery.data ?? undefined} />;
}

function GuideSteps({
  storedTrip,
  initialDraft,
}: {
  readonly storedTrip: StoredTrip;
  readonly initialDraft: GuideDraftRecord | undefined;
}) {
  const { tripId, trip, sourceText } = storedTrip;
  const guide = useGuideScreen({ tripId, trip, initialDraft });
  const navigate = useNavigate();
  const summary = routes.summary(tripId);

  async function finish() {
    await guide.discardDraft();
    await navigate(summary);
  }

  return (
    <div className={styles.screen}>
      <ScreenHeader title={es.guide.title} backTo={summary} />
      <p className={styles.stepLabel}>
        {es.planner.stepLabel(GUIDE_STEPS.indexOf(guide.step) + 1, GUIDE_STEPS.length)}
      </p>
      <h2 className={styles.stepTitle}>{es.guide.steps[guide.step]}</h2>
      {guide.step === 'prompt' ? (
        <CopyPromptStep
          intro={es.guide.promptIntro(guide.placeCount)}
          tips={es.guide.promptTips}
          prompt={guide.prompt}
          onEnterAnswer={() => {
            guide.goToStep('answer');
          }}
          onCancel={() => void navigate(summary)}
        />
      ) : (
        <>
          <GuideImportPanel
            tripId={tripId}
            tripSourceText={sourceText}
            savedAnswerText={guide.answerText}
            onAnswerChange={guide.keepAnswer}
            onSaved={() => void finish()}
            onCancel={() => {
              guide.goToStep('prompt');
            }}
          />
        </>
      )}
    </div>
  );
}
