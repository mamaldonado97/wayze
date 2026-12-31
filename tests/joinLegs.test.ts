import { describe, expect, it } from 'vitest';
import { joinLegs } from '../src/domain/replanning/joinLegs';

const START = { latitude: 38.7, longitude: -9.2 };
/** A point about `minutes` on foot north of the start (1 min ≈ 55.6 m in a straight line). */
function north(minutes: number) {
  return { latitude: START.latitude + minutes * 0.0005, longitude: START.longitude };
}
const drive = { mode: 'car', minutes: 40 } as const;
const walk = { mode: 'walk', minutes: 10 } as const;
const tram = { mode: 'tram', minutes: 20 } as const;

describe('joining the legs around a skipped stop', () => {
  it('goes on by car when any of them was, even if another took longer', () => {
    const shortDrive = { mode: 'car', minutes: 15 } as const;
    expect(joinLegs([shortDrive, tram], [START, north(200), north(400)])).toEqual({
      mode: 'car',
      minutes: 35,
    });
    expect(joinLegs([shortDrive, tram], [START, undefined, north(400)])).toEqual({
      mode: 'car',
      minutes: 35,
    });
  });

  it('saves the drive of an excursion that is skipped, but not parking again', () => {
    // There and back: what is left is a few minutes away.
    expect(joinLegs([drive, drive], [START, north(500), north(5)])).toEqual({
      mode: 'car',
      minutes: 10,
    });
  });

  it('never takes longer than the legs it replaces', () => {
    const shortDrive = { mode: 'car', minutes: 4 } as const;
    expect(joinLegs([shortDrive, shortDrive], [START, north(10), north(5)]).minutes).toBe(8);
  });

  it('still walks a short way when no leg was by car', () => {
    expect(joinLegs([walk, tram], [START, north(60), north(10)]).mode).toBe('walk');
  });
});
