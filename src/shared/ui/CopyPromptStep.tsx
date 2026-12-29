import { useCopyToClipboard } from '../hooks';
import { es } from '../i18n';
import { Button } from './Button';
import styles from './CopyPromptStep.module.css';

interface CopyPromptStepProps {
  /** What the AI will do with it, shown under «Pégalo en tu asistente de IA». */
  readonly intro: string;
  readonly tips: readonly string[];
  readonly prompt: string;
  readonly onEnterAnswer: () => void;
  readonly onCancel: () => void;
}

interface CopyPromptButtonProps {
  readonly prompt: string;
  readonly clipboard: ReturnType<typeof useCopyToClipboard>;
}

function CopyPromptButton({ prompt, clipboard }: CopyPromptButtonProps) {
  const isCopied = clipboard.status === 'copied';
  return (
    <div className={styles.part}>
      <Button
        iconName={isCopied ? 'check' : 'copy'}
        variant={isCopied ? 'secondary' : 'primary'}
        isFullWidth
        onClick={() => void clipboard.copy(prompt)}
      >
        {es.planner.copyPrompt}
      </Button>
      {isCopied && (
        <p role="status" className={styles.copied}>
          {es.planner.promptCopied}
        </p>
      )}
      {clipboard.status === 'failed' && (
        <div role="alert" className={styles.copyFailed}>
          <p>{es.planner.promptCopyFailed}</p>
          <textarea
            className={styles.promptText}
            readOnly
            value={prompt}
            aria-label={es.planner.copyPrompt}
          />
        </div>
      )}
    </div>
  );
}

/**
 * How to use a prompt for the AI: copy it, paste it in the AI, and come back
 * with the answer. Not numbered: the screen around it already counts its
 * steps. Once copied, going on to the answer becomes the main action.
 */
export function CopyPromptStep({
  intro,
  tips,
  prompt,
  onEnterAnswer,
  onCancel,
}: CopyPromptStepProps) {
  const clipboard = useCopyToClipboard();
  const { pasteTitle, answerTitle, answerHint } = es.planner.promptUse;
  return (
    <div className={styles.parts}>
      <CopyPromptButton prompt={prompt} clipboard={clipboard} />
      <section className={styles.part}>
        <h3 className={styles.partTitle}>{pasteTitle}</h3>
        <p className={styles.text}>{intro}</p>
        <ul className={styles.tips}>
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>
      <section className={styles.part}>
        <h3 className={styles.partTitle}>{answerTitle}</h3>
        <p className={styles.text}>{answerHint}</p>
        <Button
          variant={clipboard.status === 'copied' ? 'primary' : 'secondary'}
          isFullWidth
          onClick={onEnterAnswer}
        >
          {es.planner.enterAnswer}
        </Button>
        <Button variant="ghost" isFullWidth onClick={onCancel}>
          {es.planner.cancel}
        </Button>
      </section>
    </div>
  );
}
