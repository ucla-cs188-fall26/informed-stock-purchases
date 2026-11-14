/** Small line icons drawn as inline SVG, so the cards need no emoji or icon font. */
const PATHS = {
  tag: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9z M7.5 7.5h.01',
  coins: 'M12 6c-4.4 0-8 1.1-8 2.5S7.6 11 12 11s8-1.1 8-2.5S16.4 6 12 6z M4 8.5v4C4 13.9 7.6 15 12 15s8-1.1 8-2.5v-4 M4 12.5v4C4 17.9 7.6 19 12 19s8-1.1 8-2.5v-4',
  bank: 'M3 10l9-6 9 6z M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 21h18',
  wallet: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11 M16 14h2',
  trend: 'M3 17l6-6 4 4 8-8 M15 7h6v6',
  'trend-down': 'M3 7l6 6 4-4 8 8 M15 17h6v-6',
  flat: 'M3 12h16 M15 8l4 4-4 4',
  layers: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5 M3 17.5l9 5 9-5',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15.5 8.5l-2 5-5 2 2-5z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
  file: 'M6 3h8l5 5v13H6z M14 3v5h5 M9 13h7 M9 17h7',
  pin: 'M9 4h6 M10 4v6l-3 4h10l-3-4V4 M12 14v7',
  grip: 'M9 6h.01 M15 6h.01 M9 12h.01 M15 12h.01 M9 18h.01 M15 18h.01',
  alert: 'M12 3l10 18H2z M12 10v5 M12 18h.01',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M8 9h5 M8 13h5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 14 }: { name: string; size?: number }) {
  const d = PATHS[name as IconName];
  if (!d) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="icon"
    >
      <path d={d} />
    </svg>
  );
}
