import { describe, expect, it } from 'vitest';
import { getHiddenEdges } from './hiddenEdges';

describe('getHiddenEdges', () => {
  it('tells which ends have content out of sight', () => {
    expect(getHiddenEdges({ position: 0, visibleSize: 300, contentSize: 700 })).toEqual({
      hasHiddenStart: false,
      hasHiddenEnd: true,
    });
    expect(getHiddenEdges({ position: 200, visibleSize: 300, contentSize: 700 })).toEqual({
      hasHiddenStart: true,
      hasHiddenEnd: true,
    });
    expect(getHiddenEdges({ position: 399.6, visibleSize: 300, contentSize: 700 })).toEqual({
      hasHiddenStart: true,
      hasHiddenEnd: false,
    });
  });

  it('hides nothing when everything fits', () => {
    expect(getHiddenEdges({ position: 0, visibleSize: 300, contentSize: 300 })).toEqual({
      hasHiddenStart: false,
      hasHiddenEnd: false,
    });
  });
});
