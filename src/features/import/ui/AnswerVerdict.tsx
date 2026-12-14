import type { ReactNode } from 'react';
import { es } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import type { ImportValidationReport } from '../model/validationReport';
import styles from './import.module.css';

interface AnswerVerdictProps {
  readonly report: ImportValidationReport;
  /** The way to ask the AI for a correction, shown when there are errors. */
  readonly correctionAction: ReactNode;
}

function countIssues(report: ImportValidationReport) {
  const errorCount = report.issues.filter((issue) => issue.severity === 'error').length;
  return { errorCount, warningCount: report.issues.length - errorCount };
}

/**
 * The answer's outcome in one card, before the details: errors to correct
 * (with the way to ask the AI for it), or ready to save.
 */
export function AnswerVerdict({ report, correctionAction }: AnswerVerdictProps) {
  const { errorCount, warningCount } = countIssues(report);
  if (errorCount > 0) {
    return (
      <section className={`${styles.verdict ?? ''} ${styles.verdictError ?? ''}`}>
        <p className={styles.verdictTitle}>
          <Icon name="alert" />
          {es.importScreen.errorsTitle(errorCount)}
        </p>
        <p className={styles.verdictText}>{es.importScreen.errorsHint}</p>
        {correctionAction}
      </section>
    );
  }
  return (
    <section className={`${styles.verdict ?? ''} ${styles.verdictReady ?? ''}`}>
      <p className={styles.verdictTitle}>
        <Icon name="check" />
        {warningCount > 0 ? es.importScreen.readyWithWarnings : es.importScreen.noIssues}
      </p>
      {warningCount > 0 && (
        <p className={styles.verdictText}>{es.importScreen.warningsNote(warningCount)}</p>
      )}
      <p className={styles.verdictText}>{es.importScreen.reviewNote}</p>
    </section>
  );
}
