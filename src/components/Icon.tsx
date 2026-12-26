const PATHS = {
  resume: <path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none" />,
  save: <><path d="M4 4h13l3 3v13H4z" /><path d="M8 4v5h8V4M8 20v-6h8v6" /></>,
  load: <path d="M3 6h7l2 3h9v11H3z" />,
  fast: <path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" fill="currentColor" stroke="none" />,
  settings: <><circle cx="12" cy="12" r="5" strokeWidth="3.4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M18.4 5.6l-1.5 1.5M7.1 16.9l-1.5 1.5" strokeWidth="3.6" strokeLinecap="butt" /></>,
  restart: <><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3v5h-5" /></>,
  dex: <><circle cx="12" cy="12" r="9" /><path d="M3 12h6M15 12h6" /><circle cx="12" cy="12" r="3" /></>,
  cheats: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  bag: <><path d="M6 9a6 6 0 0 1 12 0v11H6z" /><path d="M9 9V5a3 3 0 0 1 6 0v1M9 14h6v6H9z" /></>,
  boxes: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></>,
  controls: <><path d="M7 7h10a5 5 0 0 1 5 6c-.4 3-1 5-3 5s-2.500-3-4-3H9c-1.500 0-2 3-4 3s-2.600-2-3-5a5 5 0 0 1 5-6z" /><path d="M8 9.500v4M6 11.500h4M16 10.500v.1M18 12.500v.1" /></>,
  quit: <><path d="M12 3v9" /><path d="M7 6a8 8 0 1 0 10 0" /></>,
  games: <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M8.5 5h7v6h-7zM9 15h3M10.5 13.5v3M15 14.5v.1M14 16.5v.1" /></>,
  video: <><rect x="2" y="4" width="20" height="13" rx="1.5" /><path d="M10 8l5 2.500-5 2.500zM8 21h8M12 17v4" /></>,
  screen: <><rect x="2" y="4" width="20" height="13" rx="1.5" /><path d="M8 21h8M12 17v4" /></>,
  sound: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12" /></>,
  language: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9S9 6 12 3z" /></>,
  engine: <><rect x="6" y="6" width="12" height="12" rx="1.5" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  cup: <path d="M7 2h10v2h4v3a5 5 0 0 1-4.600 5A5.500 5.500 0 0 1 13 14.900V18h4v3H7v-3h4v-3.100A5.500 5.500 0 0 1 7.600 12 5 5 0 0 1 3 7V4h4zm0 4H5v1a3 3 0 0 0 2 2.800zm10 0v3.800A3 3 0 0 0 19 7V6z" fill="currentColor" fillRule="evenodd" stroke="none" />,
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
