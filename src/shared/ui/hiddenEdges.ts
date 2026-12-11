// Browsers report fractional scroll positions; a pixel of slack avoids a fade that never goes away.
const SUBPIXEL_SLACK = 1;

/** Something that scrolls, measured along the way it scrolls. */
export interface ScrollExtent {
  readonly position: number;
  readonly visibleSize: number;
  readonly contentSize: number;
}

/** The ends with content scrolled out of sight. */
export interface HiddenEdges {
  readonly hasHiddenStart: boolean;
  readonly hasHiddenEnd: boolean;
}

export const NO_HIDDEN_EDGES: HiddenEdges = { hasHiddenStart: false, hasHiddenEnd: false };

export function getHiddenEdges({ position, visibleSize, contentSize }: ScrollExtent): HiddenEdges {
  return {
    hasHiddenStart: position > SUBPIXEL_SLACK,
    hasHiddenEnd: position + visibleSize < contentSize - SUBPIXEL_SLACK,
  };
}

export function areSameEdges(first: HiddenEdges, second: HiddenEdges): boolean {
  return (
    first.hasHiddenStart === second.hasHiddenStart && first.hasHiddenEnd === second.hasHiddenEnd
  );
}
