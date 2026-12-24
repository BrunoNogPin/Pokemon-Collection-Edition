import type { ReleaseGroup, Game } from '../domain/catalog';
import { gameArt, type GameArt } from '../domain/art';

const regionPalettes: Record<string, [string, string, string]> = {
  Kanto: ['#365f4f', '#8fc27f', '#dce9c6'],
  Johto: ['#5c4a3a', '#d6a75e', '#f0e3c2'],
  Hoenn: ['#24617a', '#67c1c7', '#d7f0e8'],
  Sinnoh: ['#4a4f78', '#a7b6dc', '#e6e9f5'],
  Unova: ['#54435e', '#d1938a', '#f2ded4'],
  Kalos: ['#3f5f8c', '#b7d0e8', '#f2f4e8'],
  Alola: ['#2b7d6d', '#f2c96d', '#f7ead0'],
  Galar: ['#5f3a52', '#d78aa8', '#f4e4ea'],
  Hisui: ['#6b5d43', '#c9b98d', '#efe8d4'],
  Paldea: ['#7a4a3a', '#e3a273', '#f5e7cf'],
};

/** Paisagem temática vetorial de fallback; não substitui artes oficiais. */
export function Scenery({ group, game, index }: { group: ReleaseGroup; game: Game; index: number }) {
  const art = gameArt(game.id);
  if (art.background) {
    return <img className="scenery scenery-art" src={art.background} alt="" aria-hidden="true" data-testid="scenery" />;
  }
  const [sky, hills, ground] = regionPalettes[group.region] ?? regionPalettes.Kanto;
  const seed = (group.order * 7 + index * 13) % 60;
  return (
    <svg className="scenery" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" data-testid="scenery">
      <defs>
        <linearGradient id={`sky-${group.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={sky} />
          <stop offset="100%" stopColor={hills} />
        </linearGradient>
        <radialGradient id={`glow-${group.id}`} cx="0.72" cy="0.3" r="0.55">
          <stop offset="0%" stopColor="#fff8dc" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#fff8dc" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill={`url(#sky-${group.id})`} />
      <rect width="1600" height="900" fill={`url(#glow-${group.id})`} />
      <circle cx={1180 - seed * 4} cy={190} r={78} fill="#fff3c4" opacity="0.9" />
      <path d={`M0 ${520 + seed} Q 300 ${380 + seed} 620 ${540} T 1600 ${470 - seed} V900 H0 Z`} fill={hills} opacity="0.75" />
      <path d={`M0 ${640 - seed} Q 420 ${500 + seed} 840 ${640} T 1600 ${600 + seed} V900 H0 Z`} fill={ground} opacity="0.9" />
      <rect y="760" width="1600" height="140" fill={ground} />
      {[...Array(7)].map((_, i) => (
        <ellipse key={i} cx={140 + i * 240 + seed * 3} cy={800 + (i % 3) * 22} rx={90} ry={26} fill="#ffffff" opacity="0.08" />
      ))}
      <g opacity="0.16" fill="#0b1b1a">
        <circle cx={150 + seed * 8} cy={340} r={46} />
        <circle cx={1420 - seed * 5} cy={420} r={60} />
      </g>
      <text x="1560" y="874" textAnchor="end" fontSize="30" letterSpacing="8" fill="#0b1b1a" opacity="0.35">
        {group.region.toUpperCase()}
      </text>
    </svg>
  );
}

/** Arte do Pokémon de capa centralizada no palco, sem card ou rótulos. */
export function MascotMark({ game, art = gameArt(game.id) }: { game: Game; art?: GameArt }) {
  return (
    <div className="mascot" data-testid="mascot">
      {art.mascot
        ? <img className="mascot-art" src={art.mascot} alt={game.mascot} />
        : <span className="mascot-orb" style={{ background: game.accent }} aria-hidden="true" />}
    </div>
  );
}