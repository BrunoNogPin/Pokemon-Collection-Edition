import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import type { CompanionData, DexEntry, PokemonInfo } from '../domain/bridge';
import { isTextKey, useI18n } from '../domain/i18n';
import { buttonName, type Command, type Device } from '../domain/input';
import { PokemonIcon, SpeciesIcon } from '../components/PokemonIcon';
import { TypeBadge } from '../components/TypeBadge';

const TABS = ['party', 'bag', 'here', 'boxes'] as const;
type Tab = (typeof TABS)[number];
const TAB_TEXT = { party: 'compParty', bag: 'compBag', here: 'compHere', boxes: 'compBoxes' } as const;
const SCROLL_STEP = 160;

interface CompanionProps {
  ref: Ref<{ command: (command: Command) => void }>;
  title: string;
  /** undefined enquanto carrega; null se não há jogo salvo. */
  data: CompanionData | null | undefined;
  guide: () => Promise<DexEntry[] | null>;
  /** O jogo informa onde o jogador está? */
  located: boolean;
  device: Device;
  onBack: () => void;
}

/** Painel do menu de pausa: equipe, mochila, Pokémon do lugar em que se está e caixas. */
export function Companion({ ref, title, data, guide, located, device, onBack }: CompanionProps) {
  const { language, t } = useI18n();
  const [tab, setTab] = useState<Tab>('party');
  const [index, setIndex] = useState(0);
  const [entries, setEntries] = useState<DexEntry[] | null>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { void guide().then(next => setEntries(next ?? [])); }, [guide]);
  useEffect(() => { list.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }); }, [index, tab]);

  const stored = useMemo(() => (data?.boxes ?? []).flatMap(box => box.mons.map(mon => ({ ...mon, box: box.name }))), [data]);
  const wild = useMemo(() => (data?.location && entries
    ? entries.flatMap(entry => { const places = entry.places.filter(place => place.location === data.location && place.method !== 'Trade'); return places.length ? [{ entry, places }] : []; })
    : []), [data, entries]);
  const caught = useMemo(() => new Set(data?.caught), [data]);
  const count = { party: data?.party.length ?? 0, bag: 0, here: wild.length, boxes: stored.length }[tab];
  const choose = (next: Tab) => { setTab(next); setIndex(0); };
  const step = (by: number) => choose(TABS[(TABS.indexOf(tab) + by + TABS.length) % TABS.length]);

  useImperativeHandle(ref, () => ({
    command(command) {
      if (command === 'back') onBack();
      else if (command === 'view' || command === 'boxNext') step(1);
      else if (command === 'viewBack' || command === 'boxPrevious') step(-1);
      else if (tab === 'bag') {
        if (command === 'left' || command === 'right') step(command === 'right' ? 1 : -1);
        else if (command === 'up' || command === 'down') list.current?.scrollBy({ top: command === 'down' ? SCROLL_STEP : -SCROLL_STEP });
      } else {
        const grid = list.current?.querySelector('ul');
        const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1;
        const next = index + (({ left: -1, right: 1, up: -columns, down: columns } as Record<string, number>)[command] ?? 0);
        if (next >= 0 && next < count) setIndex(next);
      }
    },
  }));

  const [previousName, nextName, backName] = device === 'keyboard' ? ['Q', 'E', 'Esc'] : [buttonName(device, 4), buttonName(device, 5), buttonName(device, 1)];
  const chosen: (PokemonInfo & { box?: string }) | undefined = tab === 'party' ? data?.party[index] : tab === 'boxes' ? stored[index] : undefined;
  const found = tab === 'here' ? wild[index] : undefined;
  const cell = (position: number) => ({ type: 'button' as const, tabIndex: -1, className: position === index ? 'is-active' : '', onClick: () => setIndex(position) });

  return (
    <section className="dex companion" data-testid="companion" data-tab={tab}>
      <header>
        <h2>Companion · {title}</h2>
        {data && (
          <span className="companion-facts">
            {data.location && <strong>{data.location}</strong>}
            {data.badges !== null && <span>{t('badges')}: {data.badges}</span>}
            <span>₽ {data.money.toLocaleString(language)}</span>
          </span>
        )}
        <button type="button" tabIndex={-1} onClick={onBack}>{backName}: {t('back')}</button>
      </header>
      <div className="companion-tabs" role="tablist">
        <small>{previousName}</small>
        {TABS.map(name => (
          <button key={name} type="button" role="tab" tabIndex={-1} aria-selected={name === tab} className={name === tab ? 'is-active' : ''} onClick={() => choose(name)}>{t(TAB_TEXT[name])}</button>
        ))}
        <small>{nextName}</small>
        {data && !data.live && <span className="companion-saved">{t('compSaved')}</span>}
      </div>
      {data === undefined && <p className="companion-empty">{t('bankMoving')}</p>}
      {data === null && <p className="companion-empty">{t('compNoSave')}</p>}
      {data && (
        <div className={tab === 'bag' ? 'dex-body companion-wide' : 'dex-body'}>
          <div ref={list} className="companion-list">
            {tab === 'party' && (data.party.length === 0 ? <p>{t('dexEmpty')}</p> : (
              <ul className="companion-party">
                {data.party.map((mon, position) => (
                  <li key={mon.index}>
                    <button {...cell(position)}>
                      <PokemonIcon pokemon={mon} />
                      <span><strong>{mon.nickname}</strong> <small>{t('level')} {mon.level}{mon.shiny ? ' ✨' : ''}</small><Health mon={mon} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
            {tab === 'bag' && (data.bag.length === 0 ? <p>{t('compEmptyBag')}</p> : data.bag.map(pocket => {
              const key = `pocket_${pocket.type}`;
              return (
                <section key={pocket.type}>
                  <h4>{isTextKey(key) ? t(key) : pocket.type}</h4>
                  <ul className="companion-items">{pocket.items.map((item, position) => <li key={`${item.name}-${position}`}>{item.name}{item.count > 1 && <small>×{item.count}</small>}</li>)}</ul>
                </section>
              );
            }))}
            {tab === 'here' && (wild.length > 0 ? (
              <ul className="dex-grid">
                {wild.map(({ entry }, position) => (
                  <li key={entry.species}><button {...cell(position)} data-state={caught.has(entry.species) ? 'caught' : 'open'} title={entry.name}><SpeciesIcon species={entry.species} name={entry.name} /></button></li>
                ))}
              </ul>
            ) : <p>{t(!located ? 'compNoPlace' : !data.location ? 'compUnknownPlace' : entries ? 'compNoWild' : 'bankMoving')}</p>)}
            {tab === 'boxes' && (stored.length > 0 ? (
              <ul className="dex-grid">
                {stored.map((mon, position) => <li key={`${mon.box}-${mon.index}`}><button {...cell(position)}><PokemonIcon pokemon={mon} /></button></li>)}
              </ul>
            ) : <p>{t('compEmptyBoxes')}</p>)}
          </div>
          {chosen && <aside className="dex-entry"><Details mon={chosen} /></aside>}
          {found && (
            <aside className="dex-entry">
              <SpeciesIcon species={found.entry.species} name={found.entry.name} />
              <h3>{found.entry.name}</h3>
              <p className="dex-state" data-state={caught.has(found.entry.species) ? 'caught' : 'none'}>{t(caught.has(found.entry.species) ? 'dexIsCaught' : 'dexIsMissing')}</p>
              <p className="type-row">{found.entry.types.map(type => <TypeBadge key={type} type={type} />)}</p>
              <div className="dex-facts">
                <h4>{data.location}</h4>
                <ul>
                  {found.places.map(place => {
                    const key = `place_${place.method.replace(/^(Old|Good|Super)_Rod$/, 'Rod')}`;
                    return <li key={place.method}>{isTextKey(key) ? t(key) : t('compWalking')} · {t('level')} {place.min === place.max ? place.min : `${place.min}–${place.max}`}</li>;
                  })}
                </ul>
              </div>
            </aside>
          )}
        </div>
      )}
    </section>
  );
}

function Health({ mon }: { mon: PokemonInfo }) {
  const { t } = useI18n();
  if (!mon.maxHp) return null;
  const share = (mon.hp ?? 0) / mon.maxHp;
  const key = `status_${mon.status}`;
  return (
    <span className="companion-health" data-level={share > 0.5 ? 'good' : share > 0.2 ? 'low' : 'bad'}>
      <i><b style={{ width: `${share * 100}%` }} /></i>
      <small>{mon.hp}/{mon.maxHp}{isTextKey(key) ? ` · ${t(key)}` : ''}</small>
    </span>
  );
}

function Details({ mon }: { mon: PokemonInfo & { box?: string } }) {
  const { t } = useI18n();
  return (
    <>
      <PokemonIcon pokemon={mon} />
      <h3>{mon.nickname}</h3>
      <p>{mon.nickname === mon.name ? '' : `${mon.name} · `}{t('level')} {mon.level}{mon.box ? ` · ${mon.box}` : ''}</p>
      {mon.types && <p className="type-row">{mon.types.map(type => <TypeBadge key={type} type={type} />)}</p>}
      <Health mon={mon} />
      <div className="dex-facts">
        {[[t('compNature'), mon.nature], [t('compAbility'), mon.ability], [t('compItem'), mon.item]].map(([label, value]) => value && <p key={label}>{label}: {value}</p>)}
        {mon.moves && mon.moves.length > 0 && <><h4>{t('compMoves')}</h4><ul>{mon.moves.map(move => <li key={move}>{move}</li>)}</ul></>}
      </div>
    </>
  );
}
