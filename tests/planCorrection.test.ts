import { describe, expect, it } from 'vitest';
import {
  applyPlanCorrection,
  buildPlanCorrectionMessage,
  formatJsonPath,
  resolvePastedPlanText,
  validatePlanValue,
} from '../src/features/import';
import { splitJsonObjects } from '../src/features/import/model/v4/extractJsonValue';
import { loadV4Plan, loadV4Request, type JsonObject } from './fixtures/v4Fixture';

function getFirstPlace(plan: JsonObject): JsonObject {
  return (plan.lugares as JsonObject[])[0] ?? {};
}

describe('v4 correction for the AI', () => {
  it('formats JSON paths the way the AI reads them', () => {
    expect(formatJsonPath(['dias', 1, 'paradas', 3, 'hora_inicio'])).toBe(
      'dias[1].paradas[3].hora_inicio',
    );
  });

  it('lists each error with its path and asks only for the affected keys', () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).categoria = 'atracción';
    (plan.viaje as JsonObject).moneda = 'euros';
    const report = validatePlanValue({ request: loadV4Request(), plan });
    const message = buildPlanCorrectionMessage(report.issues);
    expect(message).toContain('2 errores');
    expect(message).toContain('[lugares[0].categoria]');
    expect(message).toContain('recibido: "atracción"');
    expect(message).toContain('"formato": "wayze-correccion-v4"');
    expect(message).toContain('las claves viaje, lugares');
  });

  it('asks for the restaurants too when a day has no meals', () => {
    const message = buildPlanCorrectionMessage([
      {
        severity: 'error',
        code: 'DAY_WITHOUT_MEALS',
        message: 'Incompleto.',
        path: ['dias', 1, 'paradas'],
      },
    ]);
    expect(message).toContain('las claves dias, restaurantes');
  });

  it('asks to continue an answer that was cut, not to start again', () => {
    const message = buildPlanCorrectionMessage([
      { severity: 'error', code: 'JSON_TRUNCATED', message: 'Cortada.' },
    ]);
    expect(message).toContain('Continúa exactamente desde el último carácter');
  });

  it('asks for the whole answer again when the JSON itself is broken', () => {
    const message = buildPlanCorrectionMessage([
      { severity: 'error', code: 'JSON_SYNTAX_ERROR', message: 'JSON mal escrito.' },
    ]);
    expect(message).toContain('vuelve a enviar la respuesta completa');
  });
});

describe('resolvePastedPlanText', () => {
  const brokenPlan = () => {
    const plan = loadV4Plan();
    getFirstPlace(plan).categoria = 'atracción';
    return plan;
  };
  const placesCorrection = { formato: 'wayze-correccion-v4', lugares: loadV4Plan().lugares };
  const asText = (value: unknown) => JSON.stringify(value, null, 2);
  const readPlan = (text: string) => JSON.parse(text) as JsonObject;

  it('applies a correction pasted below the answer, in code blocks with words around', () => {
    const text = [
      '```json',
      asText(brokenPlan()),
      '```',
      'Aquí tienes la corrección:',
      '```json',
      asText(placesCorrection),
      '```',
    ].join('\n');
    const resolved = resolvePastedPlanText({ text, savedAnswerText: '' });
    expect(resolved.replacedKeys).toEqual(['lugares']);
    expect(getFirstPlace(readPlan(resolved.text)).categoria).toBe('mirador');
    expect(readPlan(resolved.text).formato).toBe('wayze-plan-v4');
  });

  it('applies several corrections below the answer in the order they came', () => {
    const noticesCorrection = { formato: 'wayze-correccion-v4', avisos: [] };
    const text = [brokenPlan(), placesCorrection, noticesCorrection].map(asText).join('\n');
    const resolved = resolvePastedPlanText({ text, savedAnswerText: '' });
    expect(resolved.replacedKeys).toEqual(['lugares', 'avisos']);
    expect(readPlan(resolved.text).avisos).toEqual([]);
  });

  it('applies a correction pasted alone to the saved answer', () => {
    const resolved = resolvePastedPlanText({
      text: asText(placesCorrection),
      savedAnswerText: asText(brokenPlan()),
    });
    expect(resolved.replacedKeys).toEqual(['lugares']);
    expect(getFirstPlace(readPlan(resolved.text)).categoria).toBe('mirador');
  });

  it('leaves the text as pasted when there is nothing to apply', () => {
    const answer = asText(brokenPlan());
    const correction = asText(placesCorrection);
    // A whole answer, a correction with no saved answer, or two whole answers.
    for (const [text, savedAnswerText] of [
      [answer, ''],
      [correction, ''],
      [`${answer}\n${answer}`, ''],
      ['', answer],
    ] as const) {
      expect(resolvePastedPlanText({ text, savedAnswerText })).toEqual({ text, replacedKeys: [] });
    }
  });

  it('keeps braces inside texts and a cut answer resumed with "continúa" as one answer', () => {
    expect(splitJsonObjects('{"notas": "abre a las {10:00}"}')).toHaveLength(1);
    const answer = asText(loadV4Plan());
    const cutAt = answer.indexOf('"lugares"');
    const resumed = [
      '```json',
      answer.slice(0, cutAt),
      '```',
      'Sigo:',
      '```json',
      answer.slice(cutAt),
      '```',
    ];
    expect(splitJsonObjects(resumed.join('\n'))).toHaveLength(1);
    expect(splitJsonObjects('[{"lugar_id": "L01"}, {"lugar_id": "L02"}]')).toEqual([]);
  });
});

describe('applyPlanCorrection', () => {
  it('replaces only the keys the correction brings and keeps the rest of the draft', () => {
    const draft = loadV4Plan();
    getFirstPlace(draft).categoria = 'atracción';
    const correctedPlaces = loadV4Plan().lugares;
    const result = applyPlanCorrection(
      JSON.stringify(draft),
      `\`\`\`json\n${JSON.stringify({ formato: 'wayze-correccion-v4', lugares: correctedPlaces })}\n\`\`\``,
    );
    expect(result.ok && result.value.replacedKeys).toEqual(['lugares']);
    const merged = result.ok ? (JSON.parse(result.value.text) as JsonObject) : {};
    expect(merged.formato).toBe('wayze-plan-v4');
    expect(merged.dias).toEqual(draft.dias);
    expect(validatePlanValue({ request: loadV4Request(), plan: merged }).issues).toEqual([]);
  });

  it('fails when either text has no JSON', () => {
    expect(applyPlanCorrection('{}', 'nada').ok).toBe(false);
    expect(applyPlanCorrection('nada', '{"avisos": []}').ok).toBe(false);
  });
});
