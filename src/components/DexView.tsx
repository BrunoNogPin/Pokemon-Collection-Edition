import { memo, useEffect, useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from 'react';
import type { DexEntry, DexEvolution } from '../domain/bridge';
import { filterDex, initial, NO_FILTERS, ORDERS, placeKey, STATUSES, type DexArea, type DexFilters, type DexSpecies } from '../domain/dex';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';
import { type Command, type Device } from '../domain/input';
import { keyNames } from './ui';
import { useList } from './useList';
import { SpeciesIcon } from './PokemonIcon';
import { TypeBadge, typeNames } from './TypeBadge';

const STATS: TextKey[] = ['statHp', 'statAttack', 'statDefense', 'statSpAttack', 'statSpDefense', 'statSpeed'];
const MAX_STAT = 180;
const STATUS_TEXT = { all: 'dexAll', caught: 'dexCaught', seen: 'dexSeen', missing: 'dexMissing', unseen: 'dexUnseen' } as const;
const ORDER_TEXT = { number: 'orderNumber', name: 'orderName', heavy: 'orderHeavy', light: 'orderLight', tall: 'orderTall', short: 'orderShort' } as const;
const NO_AREAS: DexArea[] = [];

interface DexProps {
  ref: Ref<{ command: (command: Command) => void }>;
  title?: string;
  list: DexSpecies[];
  /** Listas do jogo, a primeira aberta por padrão; sem elas, mostra todos os da lista. */
  areas?: DexArea[];
  /** Pokédex que dá para abrir daqui. */
  scopes?: { id: string; label: string }[];
  scope?: string;
  onScope?: (id: string) => void;
  note?: string;
  device: Device;
  /** Ficha do escolhido; undefined enquanto carrega. */
  entry: DexEntry | undefined;
  onSelect: (species: number) => void;
  onBack: () => void;
  /** Informação extra abaixo da ficha. */
  children?: ReactNode;
}

interface Option { id: string; label: string }
interface Filter { id: string; label: string; value: string; options: Option[]; choose: (id: string) => void }
type Numbered = DexSpecies & { number: number };

/** Grade de Pokémon com a ficha do escolhido ao lado; usada no launcher e dentro dos jogos. */
export function DexView({ ref, title, list, areas = NO_AREAS, scopes, scope, onScope, note, device, entry, onSelect, onBack, children }: DexProps) {
  const { language, t } = useI18n();
  const [filters, setFilters] = useState<DexFilters>(NO_FILTERS);
  const [areaId, setAreaId] = useState('');
  const [index, setIndex] = useState(0);
  /** Filtro em foco no alto da tela; -1 é a grade. */
  const [focus, setFocus] = useState(-1);
  const [open, setOpen] = useState<{ filter: string; index: number } | null>(null);
  const grid = useList<HTMLUListElement>(`${index} ${JSON.stringify(filters)}`, setIndex);
  const options = useList<HTMLDivElement>(open, next => setOpen(current => current && { ...current, index: next }));

  const area = areas.find(item => item.id === areaId) ?? areas[0];
  const numbered = useMemo((): Numbered[] => {
    if (!area) return list.map(item => ({ ...item, number: item.species }));
    const known = new Map(list.map(item => [item.species, item]));
    return area.species.flatMap((species, position) => { const item = known.get(species); return item ? [{ ...item, number: area.first + position }] : []; });
  }, [list, area]);
  const shown = useMemo(() => filterDex(numbered, filters), [numbered, filters]);
  const chosen = shown[Math.min(index, shown.length - 1)];
  const count = (state: string) => numbered.filter(item => item.state === state).length;
  const caught = count('caught');

  const species = chosen?.species;
  useEffect(() => { if (species) onSelect(species); }, [species, onSelect]);

  const change = (patch: Partial<DexFilters>) => { setFilters(current => ({ ...current, ...patch })); setIndex(0); };
  const letters = useMemo(() => [...new Set(numbered.map(item => initial(item.name)))].sort((a, b) => a.localeCompare(b)), [numbered]);
  const any = { id: '', label: t('dexAny') };
  const types = typeNames(language);
  const available: Filter[] = [
    ...(scopes && scope && onScope ? [{ id: 'scope', label: 'Pokédex', value: scope, options: scopes, choose: (id: string) => { onScope(id); setAreaId(''); change(NO_FILTERS); } }] : []),
    ...(areas.length > 1 ? [{ id: 'area', label: t('dexArea'), value: area?.id ?? '', options: areas.map(item => ({ id: item.id, label: t(item.label) })), choose: (id: string) => { setAreaId(id); setIndex(0); } }] : []),
    { id: 'status', label: t('dexShow'), value: filters.status, options: STATUSES.map(id => ({ id, label: t(STATUS_TEXT[id]) })), choose: id => change({ status: id as DexFilters['status'] }) },
    ...(list.some(item => item.types) ? [{
      id: 'type', label: t('dexType'), value: filters.type === null ? '' : String(filters.type),
      options: [any, ...types.map((label, id) => ({ id: String(id), label })).filter(({ id }) => numbered.some(item => item.types?.includes(Number(id))))],
      choose: (id: string) => change({ type: id === '' ? null : Number(id) }),
    }] : []),
    { id: 'letter', label: t('dexLetter'), value: filters.letter ?? '', options: [any, ...letters.map(id => ({ id, label: id }))], choose: id => change({ letter: id || null }) },
    { id: 'order', label: t('dexOrder'), value: filters.order, options: ORDERS.filter(id => list.some(item => item.weight) || id === 'number' || id === 'name').map(id => ({ id, label: t(ORDER_TEXT[id]) })), choose: id => change({ order: id as DexFilters['order'] }) },
  ];
  const opened = open && available.find(filter => filter.id === open.filter);
  const show = (filter: Filter) => setOpen({ filter: filter.id, index: Math.max(0, filter.options.findIndex(option => option.id === filter.value)) });
  const pick = (filter: Filter, option: Option) => { filter.choose(option.id); setOpen(null); };
  const columnsOf = (element: HTMLElement | null) => (element ? getComputedStyle(element).gridTemplateColumns.split(' ').length : 1);
  const active = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  const stepScope = (step: number) => {
    if (!scopes) return;
    const next = scopes.findIndex(item => item.id === scope) + step;
    available[0].choose(scopes[(next + scopes.length) % scopes.length].id);
  };

  useImperativeHandle(ref, () => ({
    command(command) {
      const stepFor = (columns: number) => ({ left: -1, right: 1, up: -columns, down: columns })[command as string];
      if (open && opened) {
        const step = stepFor(columnsOf(options.current));
        if (command === 'back') setOpen(null);
        else if (command === 'confirm') pick(opened, opened.options[open.index]);
        else if (step && open.index + step >= 0 && open.index + step < opened.options.length) setOpen({ ...open, index: open.index + step });
        return;
      }
      if ((command === 'boxPrevious' || command === 'boxNext') && scopes) { stepScope(command === 'boxNext' ? 1 : -1); return; }
      if (focus >= 0) {
        if (command === 'left' || command === 'right') setFocus((focus + (command === 'left' ? -1 : 1) + available.length) % available.length);
        else if (command === 'confirm') show(available[Math.min(focus, available.length - 1)]);
        else if (command === 'down' || command === 'back') setFocus(-1);
        return;
      }
      const columns = columnsOf(grid.current);
      const step = stepFor(columns);
      const now = Math.min(index, shown.length - 1);
      if (command === 'back') { if (active) change(NO_FILTERS); else onBack(); }
      else if (command === 'confirm' || (command === 'up' && now < columns)) setFocus(0);
      else if (step && now + step >= 0 && now + step < shown.length) setIndex(now + step);
    },
  }));

  return (
    <section className="dex" data-testid="dex">
      <div className="panel">
      <header>
        <h2>{title ?? 'Pokédex'}</h2>
        <span><b data-testid="dex-count">{caught}/{numbered.length}</b> · {t('dexSeenCount', { count: caught + count('seen') })}</span>
      </header>
      <div className="dex-filters" role="toolbar" aria-label={t('hintFilters')}>
        {scopes && <button type="button" tabIndex={-1} className="key" aria-hidden="true" onClick={() => stepScope(-1)}>{keyNames(device, [6], ['Q'])[0]}</button>}
        {available.map((filter, position) => (
          <div key={filter.id}>
            <button
              type="button" tabIndex={-1} aria-haspopup="listbox" aria-expanded={opened?.id === filter.id} data-filter={filter.id}
              className={`${focus === position ? 'is-active' : ''} ${filter.id !== 'scope' && filter.id !== 'area' && filter.value !== filter.options[0]?.id ? 'is-on' : ''}`}
              onClick={() => { setFocus(position); if (opened?.id === filter.id) setOpen(null); else show(filter); }}
            >
              <small>{filter.label}</small> {filter.options.find(option => option.id === filter.value)?.label ?? '—'}
            </button>
            {filter.id === 'scope' && <button type="button" tabIndex={-1} className="key" aria-hidden="true" onClick={() => stepScope(1)}>{keyNames(device, [7], ['E'])[0]}</button>}
            {open && opened?.id === filter.id && (
              <div ref={options} className="dex-options" role="listbox" aria-label={filter.label} data-count={filter.options.length > 9 ? 'many' : 'few'}>
                {filter.options.map((option, optionIndex) => (
                  <button
                    key={option.id} type="button" role="option" tabIndex={-1} aria-selected={option.id === filter.value}
                    className={optionIndex === open.index ? 'is-active' : ''} onClick={() => pick(filter, option)}
                  >{option.label}</button>
                ))}
              </div>
            )}
          </div>
        ))}
        {active && <button type="button" tabIndex={-1} className="dex-clear" onClick={() => change(NO_FILTERS)}>✕ {t('dexClear')}</button>}
      </div>
      {note && <p className="dex-note">{note}</p>}
        <ul ref={grid} className="dex-grid" onClick={() => { setOpen(null); setFocus(-1); }}>
          {shown.map((item, position) => <DexCell key={item.species} item={item} position={position} active={item === chosen} onPick={setIndex} />)}
          {shown.length === 0 && <li className="dex-empty">{t('dexEmpty')}</li>}
        </ul>
      </div>
        {chosen && (
          <aside className="panel mon" data-testid="dex-entry">
            <SpeciesIcon species={chosen.species} name={chosen.name} />
            <h3>#{chosen.number} {chosen.name}</h3>
            <p className="dex-state" data-state={chosen.state}>{t(chosen.state === 'caught' ? 'dexIsCaught' : chosen.state === 'seen' ? 'dexIsSeen' : 'dexIsMissing')}</p>
            {chosen.height ? <p>{(chosen.height / 100).toLocaleString(language)} m · {((chosen.weight ?? 0) / 10).toLocaleString(language)} kg</p> : null}
            {entry && entry.species === chosen.species && <EntryFacts entry={entry} />}
            {children}
          </aside>
        )}
    </section>
  );
}

/** Guardada entre desenhos: são mais de mil, e a cada passo só duas mudam. */
const DexCell = memo(function DexCell({ item, position, active, onPick }: { item: Numbered; position: number; active: boolean; onPick: (index: number) => void }) {
  return (
    <li>
      <button
        type="button" tabIndex={-1} data-state={item.state} className={`slot ${active ? 'is-active' : ''}`}
        title={item.name} aria-label={`${item.number} ${item.name}`} onClick={() => onPick(position)}
      >
        <SpeciesIcon species={item.species} name={item.name} />
        <small>{item.number}</small>
      </button>
    </li>
  );
});

function EntryFacts({ entry }: { entry: DexEntry }) {
  const { t } = useI18n();
  return (
    <>
      <p className="type-row">{entry.types.map(type => <TypeBadge key={type} type={type} />)}</p>
      <dl className="dex-stats">
        {entry.stats.map((value, index) => (
          <div key={STATS[index]}><dt>{t(STATS[index])}</dt><dd><i style={{ width: `${Math.min(100, (value / MAX_STAT) * 100)}%` }} /></dd><dd>{value}</dd></div>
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
        const key = placeKey(place.method);
        const how = isTextKey(key) ? ` · ${t(key)}` : '';
        return <li key={`${place.location}-${place.method}`}>{place.location}{how} · {t('level')} {place.min === place.max ? place.min : `${place.min}–${place.max}`}</li>;
      })}
      {places.length > limit && <li>+{places.length - limit}</li>}
    </ul>
  );
}
