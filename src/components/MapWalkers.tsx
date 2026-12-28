import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PokemonInfo } from '../domain/bridge';
import { useI18n } from '../domain/i18n';
import { habitatOf, walkerIcon } from '../domain/habitat';
import { homes, stroll, type Point, type RegionId, type Visitor } from '../domain/world';

/** Velocidade do passeio, em unidades do mapa por segundo. */
const SPEED = { land: 13, sea: 10, air: 22 };

/** As equipes de todos os saves, cada uma na região do seu jogo. Montar de novo (key) quando elas mudam. */
export function MapWalkers({ teams, onPick }: { teams: { gameId: string; region: RegionId; party: PokemonInfo[] }[]; onPick: (gameId: string) => void }) {
  const [walkers] = useState(() => teams.flatMap(({ gameId, region, party }) => party.map(pokemon => ({ id: `${gameId}-${pokemon.index}`, gameId, pokemon, region, habitat: habitatOf(pokemon.species, pokemon.egg) }))));
  // O destino de cada um, para nenhum parar em cima do outro.
  const [places] = useState(() => homes(walkers));
  const taken = useRef(places);
  return (
    <div className="world-walkers" data-testid="map-walkers">
      {walkers.map((walker, index) => <Walker key={walker.id} pokemon={walker.pokemon} index={index} visitor={walker} taken={taken.current} onPick={() => onPick(walker.gameId)} />)}
    </div>
  );
}

function Walker({ pokemon, index, visitor, taken, onPick }: { pokemon: PokemonInfo; index: number; visitor: Visitor; taken: Point[]; onPick: () => void }) {
  const { t } = useI18n();
  const element = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState({ to: taken[index], seconds: 0, right: index % 2 === 1, walking: false });
  /** Quantas vezes recebeu carinho; o número novo recomeça o pulinho. */
  const [cheers, setCheers] = useState(0);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || element.current?.closest('.no-motion')) return;
    let timer = 0;
    const rest = (longest: number) => {
      timer = window.setTimeout(() => {
        const from = taken[index];
        const to = stroll(visitor, from, taken.filter((_, other) => other !== index));
        const seconds = Math.hypot(to[0] - from[0], to[1] - from[1]) / SPEED[visitor.habitat];
        taken[index] = to;
        setStep(({ right }) => ({ to, seconds, right: to[0] === from[0] ? right : to[0] > from[0], walking: seconds > 0 }));
        timer = window.setTimeout(() => { setStep(last => ({ ...last, walking: false })); rest(5000); }, seconds * 1000);
      }, 500 + Math.random() * longest);
    };
    rest(2000);
    return () => window.clearTimeout(timer);
  }, [visitor, index, taken]);

  useEffect(() => {
    if (!cheers) return;
    const timer = window.setTimeout(() => setCheers(0), 2600);
    return () => window.clearTimeout(timer);
  }, [cheers]);

  const { to: [x, y], seconds, right, walking } = step;
  return (
    <div ref={element} className="world-walker" data-habitat={visitor.habitat} data-walking={walking} data-right={right}
      style={{ transform: `translate(${x}px, ${y}px)`, transitionDuration: `${seconds}s`, zIndex: Math.round(y), '--late': `${(index % 6) * -0.13}s` } as CSSProperties}>
      <button type="button" tabIndex={-1} className={cheers ? 'is-happy' : ''} aria-label={pokemon.nickname} onClick={event => { event.stopPropagation(); setCheers(cheers + 1); onPick(); }}>
        <span key={cheers}><i><img className="pokemon-icon" src={`./sprites/${walkerIcon(pokemon)}.webp`} alt={pokemon.name} /></i></span>
        <strong>{pokemon.nickname}{!pokemon.egg && <small>{t('level')} {pokemon.level}</small>}</strong>
      </button>
    </div>
  );
}
