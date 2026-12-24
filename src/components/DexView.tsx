import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { DexEntry, DexEvolution } from '../domain/bridge';
import { isTextKey, useI18n } from '../domain/i18n';
import { buttonName, type Command, type Device } from '../domain/input';
import { SpeciesIcon } from './PokemonIcon';
import { TypeBadge } from './TypeBadge';

export type DexState = 'caught' | 'seen' | 'none';
export interface DexSpecies { species: number; name: string; state: DexState }
const FILTERS = ['all', 'caught', 'missing'] as const;
const FILTER_TEXT = { all: 'dexAll', caught: 'dexCaught', missing: 'dexMissing' } as const;
const STATS = ['PS', 'ATK', 'DEF', 'SpA', 'SpD', 'SPE'];
const MAX_STAT = 180;

interface DexProps {
  ref: Ref<{ command: (command: Command) => void }>;
  title: string;
  list: DexSpecies[];
  device: Device;
  /** Ficha do escolhido; undefined enquanto carrega. */
  entry: DexEntry | undefined;
  onSelect: (species: number) => void;
  onBack: () => void;
  /** Informação extra abaixo da ficha. */
  children?: ReactNode;
}

/** Grade de Pokémon com a ficha do escolhido ao lado; usada no launcher e dentro dos jogos. */
export function DexView({ ref, title, list, device, entry, onSelect, onBack, children }: DexProps) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [index, setIndex] = useState(0);
  const grid = useRef<HTMLUListElement>(null);
  const shown = useMemo(() => list.filter(item => filter === 'all' || (item.state === 'caught') === (filter === 'caught')), [list, filter]);
  const chosen = shown[Math.min(index, shown.length - 1)];
  const caught = list.filter(item => item.state === 'caught').length;

  const species = chosen?.species;
  useEffect(() => { if (species) onSelect(species); }, [species, onSelect]);
  useEffect(() => { grid.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }); }, [index, filter]);

  const nextFilter = () => { setFilter(FILTERS[(FILTERS.indexOf(filter) + 1) % FILTERS.length]); setIndex(0); };
  useImperativeHandle(ref, () => ({
    command(command) {
      const columns = grid.current ? getComputedStyle(grid.current).gridTemplateColumns.split(' ').length : 1;
      const step = { left: -1, right: 1, up: -columns, down: columns }[command as string];
      if (command === 'back') onBack();
      else if (command === 'confirm') nextFilter();
      else if (step) setIndex(current => { const next = Math.min(current, shown.length - 1) + step; return next >= 0 && next < shown.length ? next : current; });
    },
  }));
  const [confirmName, backName] = device === 'keyboard' ? ['Enter', 'Esc'] : [buttonName(device, 0), buttonName(device, 1)];

  return (
    <section className="dex" data-testid="dex">
      <header>
        <h2>{title}</h2>
        <strong data-testid="dex-count">{caught}/{list.length}</strong>
        <progress max={Math.max(1, list.length)} value={caught} />
        <button type="button" tabIndex={-1} onClick={nextFilter}>{confirmName}: {t(FILTER_TEXT[filter])}</button>
        <button type="button" tabIndex={-1} onClick={onBack}>{backName}: {t('back')}</button>
      </header>
      <div className="dex-body">
        <ul ref={grid} className="dex-grid">
          {shown.map((item, position) => (
            <li key={item.species}>
              <button
                type="button" tabIndex={-1} data-state={item.state} className={item === chosen ? 'is-active' : ''}
                aria-label={`${item.species} ${item.name}`} onClick={() => setIndex(position)}
              >
                <SpeciesIcon species={item.species} name={item.name} />
                <small>{item.species}</small>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="dex-empty">{t('dexEmpty')}</li>}
        </ul>
        {chosen && (
          <aside className="dex-entry" data-testid="dex-entry">
            <SpeciesIcon species={chosen.species} name={chosen.name} />
            <h3>#{chosen.species} {chosen.name}</h3>
            <p className="dex-state" data-state={chosen.state}>{t(chosen.state === 'caught' ? 'dexIsCaught' : chosen.state === 'seen' ? 'dexIsSeen' : 'dexIsMissing')}</p>
            {entry && entry.species === chosen.species && <EntryFacts entry={entry} />}
            {children}
          </aside>
        )}
      </div>
    </section>
  );
}

function EntryFacts({ entry }: { entry: DexEntry }) {
  const { t } = useI18n();
  return (
    <>
      <p className="type-row">{entry.types.map(type => <TypeBadge key={type} type={type} />)}</p>
      <dl className="dex-stats">
        {entry.stats.map((value, index) => (
          <div key={STATS[index]}><dt>{STATS[index]}</dt><dd><i style={{ width: `${Math.min(100, (value / MAX_STAT) * 100)}%` }} /></dd><dd>{value}</dd></div>
        ))}
      </dl>
      {(entry.from || entry.evolutions.length > 0) && (
        <div className="dex-facts">
          <h4>{t('dexEvolution')}</h4>
          <ul>
            {entry.from && <li>{t('dexFrom', { name: entry.from.name })}: <Method step={entry.from} /></li>}
            {entry.evolutions.map(step => <li key={`${step.species}-${step.method}`}>→ {step.name}: <Method step={step} /></li>)}
          </ul>
        </div>
      )}
    </>
  );
}

function Method({ step }: { step: DexEvolution }) {
  const { t } = useI18n();
  if (step.item) return <>{step.method.startsWith('Trade') ? `${t('evoTrade')}, ` : ''}{step.item}</>;
  if (step.method.startsWith('Trade')) return <>{t('evoTrade')}</>;
  if (step.method.includes('Friendship') || step.method.includes('Affection')) return <>{t('evoFriendship')}</>;
  if (step.level > 1) return <>{t('level')} {step.level}</>;
  return <>{t('evoOther')}</>;
}

/** Lugares onde o Pokémon aparece num jogo. */
export function DexPlaces({ entry, limit }: { entry: DexEntry; limit: number }) {
  const { t } = useI18n();
  if (entry.places.length === 0) return <p>{t('dexNoPlace')}</p>;
  const places = [...entry.places].sort((a, b) => Number(a.method === 'Trade') - Number(b.method === 'Trade'));
  return (
    <ul>
      {places.slice(0, limit).map(place => {
        const key = `place_${place.method.replace(/^(Old|Good|Super)_Rod$/, 'Rod')}`;
        const how = isTextKey(key) ? ` · ${t(key)}` : '';
        return <li key={`${place.location}-${place.method}`}>{place.location}{how} · {t('level')} {place.min === place.max ? place.min : `${place.min}–${place.max}`}</li>;
      })}
      {places.length > limit && <li>+{places.length - limit}</li>}
    </ul>
  );
}
