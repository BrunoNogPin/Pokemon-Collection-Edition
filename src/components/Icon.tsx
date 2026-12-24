const PATHS = {
  resume: <path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none" />,
  save: <><path d="M4 4h13l3 3v13H4z" /><path d="M8 4v5h8V4M8 20v-6h8v6" /></>,
  load: <path d="M3 6h7l2 3h9v11H3z" />,
  fast: <path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" fill="currentColor" stroke="none" />,
  settings: <><circle cx="12" cy="12" r="5" strokeWidth="3.4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M18.4 5.6l-1.5 1.5M7.1 16.9l-1.5 1.5" strokeWidth="3.6" strokeLinecap="butt" /></>,
  restart: <><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3v5h-5" /></>,
  dex: <><circle cx="12" cy="12" r="9" /><path d="M3 12h6M15 12h6" /><circle cx="12" cy="12" r="3" /></>,
  cheats: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  companion: <><rect x="5" y="2.5" width="14" height="19" rx="3" /><circle cx="12" cy="9" r="3" /><path d="M8 17c.6-2.4 2-3.4 4-3.4s3.400 1 4 3.400" /></>,
  quit: <><path d="M12 3v9" /><path d="M7 6a8 8 0 1 0 10 0" /></>,
  games: <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M8.5 5h7v6h-7zM9 15h3M10.5 13.5v3M15 14.5v.1M14 16.5v.1" /></>,
  screen: <><rect x="2" y="4" width="20" height="13" rx="1.5" /><path d="M8 21h8M12 17v4" /></>,
  sound: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12" /></>,
  language: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9S9 6 12 3z" /></>,
  engine: <><rect x="6" y="6" width="12" height="12" rx="1.5" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  credits: <path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z" />,
};
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
