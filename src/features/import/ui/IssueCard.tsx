import { es } from '../../../shared/i18n';
import { Badge, Disclosure } from '../../../shared/ui';
import { formatJsonPath } from '../model/v4/planCorrection';
import type { ValidationIssue } from '../model/validationIssue';
import styles from './import.module.css';

interface IssueCardProps {
  readonly issue: ValidationIssue;
}

function describeLocation(issue: ValidationIssue): string {
  if (issue.path !== undefined) {
    return formatJsonPath(issue.path);
  }
  return issue.lineNumber === undefined
    ? ''
    : `${es.importScreen.lineLabel} ${String(issue.lineNumber)}`;
}

/** Where the problem is in the AI's answer and what it said: useful to the AI, not to most people. */
function IssueDetail({ issue }: IssueCardProps) {
  const location = describeLocation(issue);
  const { receivedValue, expectedDescription } = issue;
  if (location === '' && receivedValue === undefined && expectedDescription === undefined) {
    return null;
  }
  return (
    <Disclosure title={es.importScreen.technicalDetail} look="plain">
      <dl className={styles.issueValues}>
        {location !== '' && (
          <>
            <dt>{es.importScreen.pathLabel}</dt>
            <dd>{location}</dd>
          </>
        )}
        {receivedValue !== undefined && (
          <>
            <dt>{es.importScreen.received}</dt>
            <dd>
              <code>{receivedValue === '' ? es.importScreen.emptyValue : receivedValue}</code>
            </dd>
          </>
        )}
        {expectedDescription !== undefined && (
          <>
            <dt>{es.importScreen.expected}</dt>
            <dd>{expectedDescription}</dd>
          </>
        )}
      </dl>
    </Disclosure>
  );
}

export function IssueCard({ issue }: IssueCardProps) {
  const isError = issue.severity === 'error';
  return (
    <article className={`${styles.issueCard ?? ''} ${isError ? (styles.issueError ?? '') : ''}`}>
      <Badge tone={isError ? 'error' : 'paid'}>{es.importScreen.severity[issue.severity]}</Badge>
      <p className={styles.issueMessage}>{issue.message}</p>
      <IssueDetail issue={issue} />
    </article>
  );
}
