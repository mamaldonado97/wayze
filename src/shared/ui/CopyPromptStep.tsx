import type { ReactNode } from 'react';
import { useCopyToClipboard } from '../hooks';
import { es } from '../i18n';
import { Button } from './Button';
import { Icon } from './Icon';
import styles from './CopyPromptStep.module.css';

const { promptSteps } = es.planner;

interface CopyPromptStepProps {
  /** What the AI will do with it, shown under «Pégalo en tu asistente de IA». */
  readonly intro: string;
  readonly tips: readonly string[];
  readonly prompt: string;
  readonly onEnterAnswer: () => void;
  readonly onCancel: () => void;
}

interface NumberedStepProps {
  readonly number: number;
  readonly title: string;
  readonly isDone?: boolean;
  readonly children: ReactNode;
}

function NumberedStep({ number, title, isDone = false, children }: NumberedStepProps) {
  return (
    <li className={styles.step}>
      <span className={`${styles.number ?? ''} ${isDone ? (styles.done ?? '') : ''}`}>
        {isDone ? <Icon name="check" size={16} /> : number}
      </span>
      <div className={styles.stepBody}>
        <h3 className={styles.stepTitle}>{title}</h3>
        {children}
      </div>
    </li>
  );
}

/**
 * How to use a prompt for the AI, in three numbered steps: copy it, paste it
 * in the AI, and come back with the answer. Once copied, going on to the
 * answer becomes the main action.
 */
export function CopyPromptStep({
  intro,
  tips,
  prompt,
  onEnterAnswer,
  onCancel,
}: CopyPromptStepProps) {
  const clipboard = useCopyToClipboard();
  const isCopied = clipboard.status === 'copied';
  return (
    <>
      <ol className={styles.steps}>
        <NumberedStep number={1} title={promptSteps.copy} isDone={isCopied}>
          <Button
            iconName="copy"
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
        </NumberedStep>
        <NumberedStep number={2} title={promptSteps.paste}>
          <p className={styles.text}>{intro}</p>
          <ul className={styles.tips}>
            {tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </NumberedStep>
        <NumberedStep number={3} title={promptSteps.answer}>
          <p className={styles.text}>{promptSteps.answerHint}</p>
          <Button variant={isCopied ? 'primary' : 'secondary'} isFullWidth onClick={onEnterAnswer}>
            {es.planner.enterAnswer}
          </Button>
        </NumberedStep>
      </ol>
      <Button variant="ghost" isFullWidth onClick={onCancel}>
        {es.planner.cancel}
      </Button>
    </>
  );
}
