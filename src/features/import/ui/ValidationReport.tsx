import { es } from '../../../shared/i18n';
import { Disclosure, Icon, type IconName } from '../../../shared/ui';
import type { ImportValidationReport, LayerStatus } from '../model/validationReport';
import { IssueCard } from './IssueCard';
import styles from './import.module.css';

const LAYER_STATUS_ICON: Readonly<Record<LayerStatus, IconName>> = {
  passed: 'check',
  passedWithWarnings: 'alert',
  failed: 'alert',
  skipped: 'clock',
};

/** The checks in a few words: all right, or how many errors and warnings. */
function describeChecks({ issues }: ImportValidationReport): string {
  const errorCount = issues.filter((issue) => issue.severity === 'error').length;
  return issues.length === 0
    ? es.importScreen.allChecksPassed
    : es.importScreen.layerCounts(errorCount, issues.length - errorCount);
}

interface ValidationReportProps {
  readonly report: ImportValidationReport;
}

/**
 * The issues, one card each (already sorted by severity and section), then
 * the checks run on the answer, layer by layer, folded.
 */
export function ValidationReport({ report }: ValidationReportProps) {
  const { layerNames } = es.importValidation;
  return (
    <>
      {report.issues.length > 0 && (
        <section aria-labelledby="issues-title" className={styles.section}>
          <h2 id="issues-title" className={styles.sectionTitle}>
            {es.importScreen.issuesTitle}
          </h2>
          <ul className={styles.issueList}>
            {report.issues.map((issue, index) => (
              <li key={`${issue.code}-${String(index)}`}>
                <IssueCard issue={issue} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className={styles.section}>
        <Disclosure
          title={<h2 className={styles.checksTitle}>{es.importScreen.layersTitle}</h2>}
          detail={describeChecks(report)}
        >
          <ol className={styles.layerList}>
            {report.layers.map((layer) => (
              <li
                key={layer.layer}
                className={`${styles.layer ?? ''} ${styles[`layer-${layer.status}`] ?? ''}`}
              >
                <Icon name={LAYER_STATUS_ICON[layer.status]} size={18} />
                <span className={styles.layerName}>{layerNames[layer.layer]}</span>
                <span className={styles.layerStatus}>
                  {es.importScreen.layerStatus[layer.status]}
                  {layer.errorCount + layer.warningCount > 0 &&
                    ` · ${es.importScreen.layerCounts(layer.errorCount, layer.warningCount)}`}
                </span>
              </li>
            ))}
          </ol>
        </Disclosure>
      </div>
    </>
  );
}
