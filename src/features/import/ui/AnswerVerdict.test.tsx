import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ImportValidationReport } from '../model/validationReport';
import { createIssue, type ValidationIssue } from '../model/validationIssue';
import { AnswerVerdict } from './AnswerVerdict';

function buildReport(issues: readonly ValidationIssue[]): ImportValidationReport {
  return { kind: 'fullOutput', layers: [], issues, trip: undefined, canCreateSheet: false };
}

const ERROR = createIssue({ code: 'INVALID_TIME', message: 'hora mal' });
const WARNING = createIssue({ code: 'ID_SEQUENCE_GAP', message: 'hueco' });

function renderVerdict(issues: readonly ValidationIssue[]) {
  render(
    <AnswerVerdict report={buildReport(issues)} correctionAction={<button>Corregir</button>} />,
  );
}

describe('AnswerVerdict', () => {
  it('counts the errors and offers the correction', () => {
    renderVerdict([ERROR, ERROR, WARNING]);
    expect(screen.getByText('2 errores que corregir')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Corregir' })).toBeInTheDocument();
  });

  it('says the answer can be saved, pointing at the warnings if there are any', () => {
    renderVerdict([WARNING]);
    expect(screen.getByText('Se puede guardar')).toBeInTheDocument();
    expect(screen.getByText(/^1 aviso más abajo/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Corregir' })).not.toBeInTheDocument();
  });

  it('says all is well when there is nothing to report', () => {
    renderVerdict([]);
    expect(screen.getByText('Todo correcto: el viaje está listo.')).toBeInTheDocument();
    expect(screen.queryByText(/aviso/)).not.toBeInTheDocument();
  });
});
