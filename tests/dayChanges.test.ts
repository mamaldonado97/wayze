import { describe, expect, it } from 'vitest';
import {
  appendDayChange,
  clearDayChanges,
  findLastDayChange,
  listDayAdjustments,
  removeDayChange,
  type DayChange,
} from '../src/domain/replanning';
import { readStoredDayChanges, toStoredDayChange } from '../src/schema';

const DATE = '2026-12-13';
const OTHER_DATE = '2026-12-12';

const delay: DayChange = {
  changeId: 'delay',
  createdAt: '2026-12-13T14:50:00Z',
  createdBy: 'luis@example.com',
  adjustments: [{ kind: 'delay', stopId: '3-4', minutes: 25 }],
};
const recovery: DayChange = {
  changeId: 'recovery',
  createdAt: '2026-12-13T14:52:00Z',
  createdBy: undefined,
  adjustments: [
    { kind: 'stopMode', stopId: '3-5', mode: 'passingBy' },
    { kind: 'stopMode', stopId: '3-6', mode: 'skipped' },
  ],
};

describe('day changes', () => {
  const changes = appendDayChange(appendDayChange({}, { date: DATE, change: delay }), {
    date: DATE,
    change: recovery,
  });

  it('adds changes to the end of their day and lists their adjustments in order', () => {
    expect(listDayAdjustments(changes, DATE)).toEqual([
      ...delay.adjustments,
      ...recovery.adjustments,
    ]);
    expect(listDayAdjustments(changes, OTHER_DATE)).toEqual([]);
    expect(findLastDayChange(changes, DATE)).toBe(recovery);
    expect(findLastDayChange(changes, OTHER_DATE)).toBeUndefined();
  });

  it('takes back one change, all its adjustments together', () => {
    expect(removeDayChange(changes, { date: DATE, changeId: 'recovery' })).toEqual({
      [DATE]: [delay],
    });
  });

  it('drops a day left without changes, and clears a day', () => {
    const withOtherDay = appendDayChange(changes, { date: OTHER_DATE, change: delay });
    expect(removeDayChange(withOtherDay, { date: OTHER_DATE, changeId: 'delay' })).toEqual(changes);
    expect(clearDayChanges(withOtherDay, DATE)).toEqual({ [OTHER_DATE]: [delay] });
  });
});

describe('stored day changes', () => {
  it('leaves out empty keys, which Firestore does not accept', () => {
    expect(toStoredDayChange(recovery)).toEqual({
      changeId: 'recovery',
      createdAt: recovery.createdAt,
      adjustments: recovery.adjustments,
    });
    expect(toStoredDayChange(delay).createdBy).toBe('luis@example.com');
  });

  it('reads them back, leaving out what does not read instead of failing', () => {
    expect(
      readStoredDayChanges({
        [DATE]: [
          toStoredDayChange(delay),
          toStoredDayChange(recovery),
          { changeId: 'future', createdAt: '', adjustments: [{ kind: 'reorder' }] },
          'not a change',
        ],
        [OTHER_DATE]: [{ changeId: '' }],
      }),
    ).toEqual({ [DATE]: [delay, recovery] });
    expect(readStoredDayChanges(undefined)).toEqual({});
    expect(readStoredDayChanges(['not', 'by', 'date'])).toEqual({});
  });
});
