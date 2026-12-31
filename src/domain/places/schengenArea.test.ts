import { describe, expect, it } from 'vitest';
import { isSchengenCountry } from './schengenArea';

describe('isSchengenCountry', () => {
  it.each(['ES', 'PT', 'CH', 'NO', 'HR', 'RO'])('has no passport control with %s', (code) => {
    expect(isSchengenCountry(code)).toBe(true);
  });

  it.each(['GB', 'IE', 'CY', 'MA', 'JP'])('has passport control with %s', (code) => {
    expect(isSchengenCountry(code)).toBe(false);
  });
});
