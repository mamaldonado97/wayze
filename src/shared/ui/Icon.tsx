/** Line icons drawn on a 24×24 grid with the current text colour. */
const ICON_PATHS = {
  calendar:
    'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14',
  utensils: 'M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10m10-18c-2 1-3 4-3 7h3v11',
  summary: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
  clock: 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  walk: 'M13 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM10 21l2-6 3 3v3m-5-9 1-4 4 3 3 1M9 9l-3 3',
  tram: 'M8 3h8M12 3v3M7 6h10a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1Zm-1 6h12M9 18l-2 3m8-3 2 3',
  metro:
    'M6 4h12a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Zm-2 7h16M8 21l2-3m6 3-2-3',
  bus: 'M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2Zm-2 7h16M7 17v3m10-3v3',
  car: 'M5 17h14v-5l-2-5H7l-2 5v5Zm0-5h14M7 17v2m10-2v2',
  ferry: 'M4 15l2 5h12l2-5H4Zm3 0V9h10v6M12 4v5',
  arrowLeft: 'M15 5l-7 7 7 7',
  chevronRight: 'M9 5l7 7-7 7',
  chevronDown: 'M5 9l7 7 7-7',
  chevronUp: 'M5 15l7-7 7 7',
  play: 'M7 4l13 8-13 8V4Z',
  pause: 'M8 5v14m8-14v14',
  stop: 'M6 6h12v12H6z',
  phone: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a1 1 0 0 1-1 1A17 17 0 0 1 4 5a1 1 0 0 1 1-1Z',
  pin: 'M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  external: 'M14 4h6v6m0-6-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M12.6 5.5a.6.6 0 1 1-1.2 0 .6.6 0 0 1 1.2 0ZM12.6 12a.6.6 0 1 1-1.2 0 .6.6 0 0 1 1.2 0ZM12.6 18.5a.6.6 0 1 1-1.2 0 .6.6 0 0 1 1.2 0Z',
  close: 'M6 6l12 12M18 6 6 18',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  share: 'M16 6a2 2 0 1 0 0-.01M6 12a2 2 0 1 0 0-.01M16 18a2 2 0 1 0 0-.01M8 11l6-4m-6 6 6 4',
  alert:
    'M12 9v4m0 4h.01M10.3 4.5 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.5a2 2 0 0 0-3.4 0Z',
  check: 'M5 12l5 5L20 7',
  ticket: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7Zm10 0v10',
  sunset: 'M3 18h18M7 14a5 5 0 0 1 10 0M12 4v3M5 8l2 2m12-2-2 2',
  wifiOff:
    'M4 4l16 16M2.5 9.5A14 14 0 0 1 7 6.6M11.5 5.5a14 14 0 0 1 10 4M6 13.3a9 9 0 0 1 4.5-2.4M15.5 11.6a9 9 0 0 1 2.5 1.7M9.5 16.8a4 4 0 0 1 4 -.6M12 20h.01',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  upload: 'M12 16V4m0 0-4 4m4-4 4 4M5 20h14',
  users:
    'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3-5.2',
  star: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5L12 16.6 7.1 19.2 8 13.7 4 9.8 9.5 9 12 4Z',
  shield: 'M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3Zm-3 9 2 2 4-4',
  coin: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5.5-3.2a4 4 0 1 0 0 6.4M8 11h5m-5 2h5',
  plug: 'M9 3v5m6-5v5M6 8h12v3a6 6 0 0 1-12 0V8Zm6 9v4',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-1v5m0-8h.01',
  book: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2Zm0 0v14',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  plane:
    'M12 2.5c.8 0 1.5.7 1.5 1.5v5l7 4v2l-7-2v4.5l2 1.5V21l-3.5-1-3.5 1v-2l2-1.5V13l-7 2v-2l7-4V4c0-.8.7-1.5 1.5-1.5Z',
} as const;

export type IconName = keyof typeof ICON_PATHS;

const DEFAULT_ICON_SIZE = 20;

/**
 * The same icon as markup, for places that take an HTML string instead of a
 * React element (Leaflet's map markers).
 */
export function renderIconMarkup(name: IconName, size = DEFAULT_ICON_SIZE): string {
  return `<svg aria-hidden="true" focusable="false" width="${String(size)}" height="${String(size)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[name]}"/></svg>`;
}

interface IconProps {
  readonly name: IconName;
  readonly size?: number;
}

/** Decorative icon; give the surrounding control an accessible name. */
export function Icon({ name, size = DEFAULT_ICON_SIZE }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
