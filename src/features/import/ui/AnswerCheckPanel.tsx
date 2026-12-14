import { useId, useRef, useState, type ReactNode } from 'react';
import { useCopyToClipboard } from '../../../shared/hooks';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import type { ImportValidationReport } from '../model/validationReport';
import { AnswerVerdict } from './AnswerVerdict';
import { ValidationReport } from './ValidationReport';
import styles from './import.module.css';

/** How the box asks for the AI's correction, which differs between the plan and the guide. */
export interface CorrectionGuidance {
  readonly label: string;
  /** What to do with the copied correction and what happens to what is pasted back. */
  readonly hint: string;
  readonly placeholder: string;
}

interface AnswerCheckPanelProps {
  readonly text: string;
  readonly onTextChange: (text: string) => void;
  /** Empties the box once the correction is copied, so only the AI's reply is pasted in it. */
  readonly onClear: () => void;
  /** An example of what to paste, shown in the empty box. */
  readonly placeholder: string;
  readonly correctionGuidance: CorrectionGuidance;
  /** What to say under the text while it is checked, or after a correction is applied. */
  readonly statusMessage: string | undefined;
  readonly report: ImportValidationReport | undefined;
  readonly correctionMessage: string;
  /** Shown above the checks, e.g. when a correction is pasted with no answer to apply it to. */
  readonly notice?: ReactNode;
  /** The button that saves the result, with its hint. */
  readonly saveAction: ReactNode;
  readonly onCancel: () => void;
}

/**
 * The step where the AI's answer is pasted: the box, the correction to send
 * back when it has errors, the checks, and save or cancel. Generating the
 * correction empties the box, which then asks for the AI's reply.
 */
export function AnswerCheckPanel(props: AnswerCheckPanelProps) {
  const clipboard = useCopyToClipboard();
  const textareaId = useId();
  const hintId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [hasCopiedCorrection, setHasCopiedCorrection] = useState(false);
  const isAwaitingCorrection = hasCopiedCorrection && props.text === '';
  const hasErrors = props.report?.issues.some((issue) => issue.severity === 'error') === true;
  const canSave = props.report !== undefined && !hasErrors;

  async function generateCorrection() {
    // If copying fails, the answer stays: the message is shown to copy by hand.
    if (await clipboard.copy(props.correctionMessage)) {
      setHasCopiedCorrection(true);
      props.onClear();
      textareaRef.current?.focus();
    }
  }

  return (
    <>
      <label className={styles.textareaLabel} htmlFor={textareaId}>
        {isAwaitingCorrection ? props.correctionGuidance.label : es.importScreen.textareaLabel}
      </label>
      {isAwaitingCorrection && (
        <p id={hintId} className={styles.textareaHint}>
          {props.correctionGuidance.hint}
        </p>
      )}
      <textarea
        ref={textareaRef}
        id={textareaId}
        className={styles.textarea}
        value={props.text}
        placeholder={
          isAwaitingCorrection ? props.correctionGuidance.placeholder : props.placeholder
        }
        spellCheck={false}
        aria-describedby={isAwaitingCorrection ? hintId : undefined}
        onChange={(event) => {
          props.onTextChange(event.target.value);
        }}
      />
      <p className={styles.statusLine} aria-live="polite">
        {props.statusMessage}
      </p>
      {props.notice}
      {props.report !== undefined && (
        <>
          <AnswerVerdict
            report={props.report}
            correctionAction={
              <div className={styles.correctionAction}>
                <Button iconName="copy" isFullWidth onClick={() => void generateCorrection()}>
                  {es.importScreen.copyCorrection}
                </Button>
                {clipboard.status === 'failed' && (
                  <div role="alert">
                    <p>{es.importScreen.copyFailed}</p>
                    <textarea
                      className={styles.fallbackText}
                      readOnly
                      value={props.correctionMessage}
                    />
                  </div>
                )}
              </div>
            }
          />
          <ValidationReport report={props.report} />
        </>
      )}
      {/* Once the answer can be saved, saving stays at hand at the foot of the screen. */}
      <div
        className={`${styles.footerActions ?? ''} ${canSave ? (styles.stickyFooter ?? '') : ''}`}
      >
        {props.saveAction}
        <Button variant="ghost" isFullWidth onClick={props.onCancel}>
          {es.planner.cancel}
        </Button>
      </div>
    </>
  );
}
