import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import type { DexEntry, DexEvolution } from '../domain/bridge';
import { filterDex, giantMeters, initial, NO_FILTERS, ORDERS, placeKey, shownForms, STATUSES, type DexArea, type DexFilters, type DexSpecies } from '../domain/dex';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';
import { type Command, type Device } from '../domain/input';
import { flavorsOf, useDexTexts } from '../domain/dexTexts';
import { themed } from '../domain/theme';
import { matchups } from '../domain/typeChart';
import { keyNames, type Hint } from './ui';
import { useList } from './useList';
import { SpeciesIcon } from './PokemonIcon';
import { TypeBadge, typeNames } from './TypeBadge';

const STATS: TextKey[] = ['statHp', 'statAttack', 'statDefense', 'statSpAttack', 'statSpDefense', 'statSpeed'];
const MAX_STAT = 180;
const STATUS_TEXT = { all: 'dexAll', caught: 'dexCaught', seen: 'dexSeen', missing: 'dexMissing', unseen: 'dexUnseen' } as const;
const ORDER_TEXT = { number: 'orderNumber', name: 'orderName', heavy: 'orderHeavy', light: 'orderLight', tall: 'orderTall', short: 'orderShort' } as const;
const [GRID, SHEET] = [-1, -2];
const NO_AREAS: DexArea[] = [];
const NO_GAMES: string[] = [];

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
  /** Jogo cujo estilo a tela segue; sem ele, o do launcher ou o da tela em volta. */
  themeId?: string;
  /** Geração cujas regras de tipos valem; sem ela, as atuais. */
  generation?: number;
  /** Jogos cuja descrição aparece primeiro. */
  flavorsFrom?: readonly string[];
  /** Ficha do escolhido; undefined enquanto carrega. */
  entry: DexEntry | undefined;
  onSelect: (species: number) => void;
  /** Legenda enquanto se lê a ficha; null volta à da tela. */
  onHints: (hints: Hint[] | null) => void;
  /** Sem ele, voltar só limpa os filtros. */
  onBack?: () => void;
  /** Informação extra abaixo da ficha. */
  children?: ReactNode;
}

interface Option { id: string; label: string }
interface Filter { id: string; label: string; value: string; options: Option[]; choose: (id: string) => void }
type Numbered = DexSpecies & { number: number };

/** Grade de Pokémon com a ficha do escolhido ao lado; usada no launcher e dentro dos jogos. */
export function DexView({ ref, title, list, areas = NO_AREAS, scopes, scope, onScope, note, device, themeId, generation, flavorsFrom = NO_GAMES, entry, onSelect, onHints, onBack, children }: DexProps) {
  const { language, t } = useI18n();
  const [filters, setFilters] = useState<DexFilters>(NO_FILTERS);
  const [areaId, setAreaId] = useState('');
  const [index, setIndex] = useState(0);
  /** Filtro em foco no alto da tela, a grade ou a ficha do lado. */
  const [focus, setFocus] = useState(GRID);
  const sheet = useRef<HTMLElement>(null);
  /** Forma à mostra, na ordem da fila; volta à comum quando o Pokémon muda. */
  const [posing, setPosing] = useState({ species: 0, at: 0 });
  /** Quem estava escolhido ao trocar de Pokédex, para continuar nele. */
  const kept = useRef(0);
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
  useEffect(() => {
    if (!kept.current) return;
    const same = shown.findIndex(item => item.species === kept.current);
    kept.current = 0;
    setIndex(Math.max(0, same));
  }, [shown]);
  useEffect(() => { sheet.current?.scrollTo({ top: 0 }); }, [species]);
  // Cada forma seguida da versão brilhante dela.
  const poses = useMemo(() => (chosen ? shownForms(chosen).flatMap(form => [{ ...form, shiny: false }, { ...form, shiny: true }]) : []), [chosen]);
  const poseAt = posing.species === species && posing.at < poses.length ? posing.at : 0;
  const form = poses[poseAt];
  const data = form && form.id !== '0' ? form.data : undefined;
  const giant = chosen && form ? giantMeters(chosen.species, form.id) : undefined;
  const pose = (step: number) => { if (species) setPosing({ species, at: (poseAt + step + poses.length) % poses.length }); };
  useEffect(() => { if (species) onSelect(species); }, [species, onSelect]);

  const texts = useDexTexts(language);
  const flavors = useMemo(() => (texts && species ? flavorsOf(texts, species, flavorsFrom) : []), [texts, species, flavorsFrom]);
  /** Descrição à mostra; volta à primeira quando o Pokémon muda. */
  const [reading, setReading] = useState({ species: 0, at: 0 });
  const readingAt = reading.species === species ? reading.at % Math.max(1, flavors.length) : 0;
  const nextFlavor = () => { if (species && flavors.length > 1) setReading({ species, at: readingAt + 1 }); };

  const change = (patch: Partial<DexFilters>) => { setFilters(current => ({ ...current, ...patch })); setIndex(0); };
  const letters = useMemo(() => [...new Set(numbered.map(item => initial(item.name)))].sort((a, b) => a.localeCompare(b)), [numbered]);
  const any = { id: '', label: t('dexAny') };
  const types = typeNames(language);
  const available: Filter[] = [
    ...(scopes && scope && onScope ? [{ id: 'scope', label: 'Pokédex', value: scope, options: scopes, choose: (id: string) => { kept.current = species ?? 0; onScope(id); setAreaId(''); } }] : []),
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

  const command = (command: Command) => {
      const stepFor = (columns: number) => ({ left: -1, right: 1, up: -columns, down: columns })[command as string];
      if (open && opened) {
        const step = stepFor(columnsOf(options.current));
        if (command === 'back') setOpen(null);
        else if (command === 'confirm') pick(opened, opened.options[open.index]);
        else if (step && open.index + step >= 0 && open.index + step < opened.options.length) setOpen({ ...open, index: open.index + step });
        return;
      }
      if (command === 'nextGame') { nextFlavor(); return; }
      if (command === 'restart') { setFocus(focus >= 0 ? GRID : 0); return; }
      if ((command === 'boxPrevious' || command === 'boxNext') && scopes) { stepScope(command === 'boxNext' ? 1 : -1); return; }
      if (focus >= 0) {
        if (command === 'left' || command === 'right') setFocus((focus + (command === 'left' ? -1 : 1) + available.length) % available.length);
        else if (command === 'confirm') show(available[Math.min(focus, available.length - 1)]);
        else if (command === 'down' || command === 'back') setFocus(GRID);
        return;
      }
      if (focus === SHEET) {
        if (command === 'up' || command === 'down') sheet.current?.scrollBy({ top: (command === 'up' ? -0.35 : 0.35) * sheet.current.clientHeight, behavior: 'smooth' });
        else if (command === 'left' || command === 'right') pose(command === 'left' ? -1 : 1);
        else if (command === 'back' || command === 'confirm') setFocus(GRID);
        return;
      }
      const columns = columnsOf(grid.current);
      const step = stepFor(columns);
      const now = Math.min(index, shown.length - 1);
      if (command === 'back') { if (active) change(NO_FILTERS); else onBack?.(); }
      else if (command === 'confirm') { if (chosen) setFocus(SHEET); }
      else if (command === 'up' && now < columns) setFocus(0);
      else if (step && now + step >= 0 && now + step < shown.length) setIndex(now + step);
  };
  useImperativeHandle(ref, () => ({ command }));

  // Lendo a ficha, a legenda da tela passa a ser a dela.
  const latest = useRef(command);
  latest.current = command;
  const onSheet = focus === SHEET && chosen !== undefined;
  const moreFlavors = flavors.length > 1;
  useEffect(() => {
    onHints(!onSheet ? null : [
      { keys: ['↑', '↓'], label: t('hintScroll') },
      { keys: ['←', '→'], label: t('hintForm') },
      ...(moreFlavors ? [{ keys: keyNames(device, [8], ['G']), label: t('hintFlavor'), onClick: () => latest.current('nextGame') }] : []),
      { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: () => latest.current('back') },
    ]);
  }, [onSheet, moreFlavors, device, language, onHints]);

  return (
    <section className="dex" {...(themeId ? themed(themeId) : {})} data-testid="dex">
      <div className="panel">
      <header>
        <h2>{title ?? 'Pokédex'}</h2>
        <span><b data-testid="dex-count">{caught}/{numbered.length}</b> · {t('dexSeenCount', { count: caught + count('seen') })}</span>
      </header>
      <div className="dex-filters" role="toolbar" aria-label={t('hintFilters')}>
        {scopes && <button type="button" tabIndex={-1} className="key" aria-hidden="true" onClick={() => stepScope(-1)}>{keyNames(device, [6], ['A'])[0]}</button>}
        {available.map((filter, position) => (
          <div key={filter.id}>
            <button
              type="button" tabIndex={-1} aria-haspopup="listbox" aria-expanded={opened?.id === filter.id} data-filter={filter.id}
              className={`${focus === position ? 'is-active' : ''} ${filter.id !== 'scope' && filter.id !== 'area' && filter.value !== filter.options[0]?.id ? 'is-on' : ''}`}
              onClick={() => { setFocus(position); if (opened?.id === filter.id) setOpen(null); else show(filter); }}
            >
              <small>{filter.label}</small> {filter.options.find(option => option.id === filter.value)?.label ?? '—'}
            </button>
            {filter.id === 'scope' && <button type="button" tabIndex={-1} className="key" aria-hidden="true" onClick={() => stepScope(1)}>{keyNames(device, [7], ['D'])[0]}</button>}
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
        <ul ref={grid} className="dex-grid" onClick={() => { setOpen(null); setFocus(GRID); }}>
          {shown.map((item, position) => <DexCell key={item.species} item={item} position={position} active={item === chosen} onPick={setIndex} />)}
          {shown.length === 0 && <li className="dex-empty">{t('dexEmpty')}</li>}
        </ul>
      </div>
        {chosen && (
          <aside ref={sheet} className="panel mon dex-mon" data-testid="dex-entry" data-reading={focus === SHEET || undefined}>
            <div className="dex-portrait"><SpeciesIcon key={`${chosen.species} ${poseAt}`} species={chosen.species} name={chosen.name} form={form.id} shiny={form.shiny} /></div>
            <h3>#{chosen.number} {chosen.name}</h3>
            <div className="dex-forms" data-testid="dex-forms">
              <div>
                {poses.map((item, at) => (
                  <button key={at} type="button" tabIndex={-1} title={poseName(item, t)} aria-pressed={at === poseAt} ref={element => { if (at === poseAt && element) center(element); }} onClick={() => setPosing({ species: chosen.species, at })}>
                    <SpeciesIcon species={chosen.species} name={poseName(item, t)} form={item.id} shiny={item.shiny} />
                    {item.shiny && <i aria-hidden="true">✨</i>}
                  </button>
                ))}
              </div>
              <small>{poseName(form, t)} · {poseAt + 1}/{poses.length}</small>
            </div>
            {texts?.genus[chosen.species] && <p className="dex-genus" data-testid="dex-genus">{texts.genus[chosen.species]}</p>}
            <p className="dex-state" data-state={chosen.state}>{t(chosen.state === 'caught' ? 'dexIsCaught' : chosen.state === 'seen' ? 'dexIsSeen' : 'dexIsMissing')}</p>
            {giant ? <p>{giant}+ m · ??? kg</p> : chosen.height ? <p>{((data?.height || chosen.height) / 100).toLocaleString(language)} m · {((data?.weight || chosen.weight || 0) / 10).toLocaleString(language)} kg</p> : null}
            {chosen.types && <p className="type-row">{(data?.types ?? chosen.types).map(type => <TypeBadge key={type} type={type} />)}</p>}
            {flavors.length > 0 && (
              <button type="button" tabIndex={-1} className="dex-flavor" data-testid="dex-flavor" onClick={nextFlavor}>
                <q key={`${species} ${readingAt}`} lang={language === 'pt-BR' ? 'en' : language}>{flavors[readingAt].text}</q>
                <small><b>{flavors[readingAt].games}</b>{flavors.length > 1 && <span><kbd className="key">{keyNames(device, [8], ['G'])[0]}</kbd> {readingAt + 1}/{flavors.length}</span>}</small>
              </button>
            )}
            {chosen.types && chosen.types.length > 0 && <Matchups types={data?.types ?? chosen.types} generation={generation} />}
            <Stats values={data?.stats ?? (entry?.species === chosen.species ? entry.stats : chosen.stats) ?? []} />
            {entry && entry.species === chosen.species && <Evolutions entry={entry} />}
            {children}
          </aside>
        )}
    </section>
  );
}

type Translate = ReturnType<typeof useI18n>['t'];
/** Nome da forma; o PKHeX escreve os sexos só com a letra. */
const formName = ({ name }: { name: string }, t: Translate) => (name === 'Emax' ? t('dexEternamax') : name.startsWith('Gmax') ? name.replace(/^Gmax-?/, rest => t('dexGigantamax') + (rest.endsWith('-') ? ' · ' : '')) : name === 'M' ? t('genderMale') : name === 'F' ? t('genderFemale') : !name || name === 'Normal' ? t('dexFormBase') : name.replace(/^([MF])-/, (_, sex: string) => `${t(sex === 'M' ? 'genderMale' : 'genderFemale')} · `));
const poseName = (pose: { name: string; shiny: boolean }, t: Translate) => (pose.shiny ? `${formName(pose, t)} · ${t('dexShiny')}` : formName(pose, t));
/** Deixa a forma escolhida no meio da fila, sem rolar a ficha. */
const center = (element: HTMLElement) => { const row = element.parentElement!; row.scrollLeft = element.offsetLeft - row.offsetLeft - (row.clientWidth - element.offsetWidth) / 2; };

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

const TIMES: Record<string, string> = { 0.25: '¼', 0.5: '½' };

/** Fraquezas, resistências e imunidades, pelos tipos. */
function Matchups({ types, generation }: { types: readonly number[]; generation?: number }) {
  const { t } = useI18n();
  const { weak, resists, immune } = matchups(types, generation);
  const rows: [TextKey, { type: number; times: number }[]][] = [['dexWeak', weak], ['dexResists', resists], ['dexImmune', immune.map(type => ({ type, times: 0 }))]];
  return (
    <dl className="dex-matchups" data-testid="dex-matchups">
      {rows.filter(([, list]) => list.length > 0).map(([label, list]) => (
        <div key={label}><dt>{t(label)}</dt><dd>{list.map(({ type, times }) => <TypeBadge key={type} type={type} note={times > 0 ? `×${TIMES[times] ?? times}` : undefined} />)}</dd></div>
      ))}
    </dl>
  );
}

function Stats({ values }: { values: number[] }) {
  const { t } = useI18n();
  return (
    <dl className="dex-stats">
      {values.map((value, index) => (
        <div key={STATS[index]}><dt>{t(STATS[index])}</dt><dd><i style={{ '--fill': Math.min(1, value / MAX_STAT) } as CSSProperties} /></dd><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

function Evolutions({ entry }: { entry: DexEntry }) {
  const { t } = useI18n();
  if (!entry.from && entry.evolutions.length === 0) return null;
  return (
    <div className="dex-facts">
      <h4>{t('dexEvolution')}</h4>
      <ul>
        {entry.from && <li>{t('dexFrom', { name: entry.from.name })}: <Method step={entry.from} /></li>}
        {entry.evolutions.map(step => <li key={`${step.species}-${step.method}`}>→ {step.name}: <Method step={step} /></li>)}
      </ul>
    </div>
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
