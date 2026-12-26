import { useEffect, useRef } from 'react';
import { MonCard } from '../components/MonCard';
import { SpeciesIcon } from '../components/PokemonIcon';
import { TypeBadge } from '../components/TypeBadge';
import { Tabs } from '../components/ui';
import type { CompanionData, DexEntry } from '../domain/bridge';
import { placeKey } from '../domain/dex';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';

type DexPlace = DexEntry['places'][number];
export type TeamTab = 'party' | 'here';
export interface Wild { entry: DexEntry; places: DexPlace[]; caught: boolean }

/** Pokémon que aparecem onde o jogador está; os que faltam vêm primeiro. */
export function wildHere(data: CompanionData | null | undefined, entries: DexEntry[] | null): Wild[] {
  if (!data?.location || !entries) return [];
  const caught = new Set(data.caught);
  return entries.flatMap((entry): Wild[] => {
    const places = entry.places.filter(place => place.location === data.location && place.method !== 'Trade');
    return places.length ? [{ entry, places, caught: caught.has(entry.species) }] : [];
  }).sort((a, b) => Number(a.caught) - Number(b.caught));
}

const levels = (places: DexPlace[]) => {
  const [min, max] = [Math.min(...places.map(place => place.min)), Math.max(...places.map(place => place.max))];
  return min === max ? String(min) : `${min}–${max}`;
};

/** Aviso de que o jogo não foi lido agora: os dados são do último save. */
export function SavedNote({ data }: { data: CompanionData | null | undefined }) {
  const { t } = useI18n();
  return data && !data.live ? <p className="notice">{t('compSaved')}</p> : null;
}

interface TeamSideProps {
  /** O jogo informa onde o jogador está? Sem isso, só a equipe aparece. */
  located: boolean;
  tab: TeamTab;
  data: CompanionData | null | undefined;
  wild: Wild[];
  /** Motivo de a lista da área estar vazia. */
  empty: TextKey;
  /** Cartão escolhido; null quando a seleção está no menu. */
  index: number | null;
  /** null quando LB e RB estão trocando outra coisa. */
  keys: string[] | null;
  onTab: (tab: TeamTab) => void;
  onPick: (index: number) => void;
}

/** Lado esquerdo do menu de pausa: a equipe ou os Pokémon da área. */
export function TeamSide({ located, tab, data, wild, empty, index, keys, onTab, onPick }: TeamSideProps) {
  const { language, t } = useI18n();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }); }, [index, tab]);
  const other = () => onTab(tab === 'party' ? 'here' : 'party');
  const message: TextKey | null = data === undefined ? 'bankMoving' : data === null ? 'compNoSave' : tab === 'here' && wild.length === 0 ? empty : null;
  const place = data?.location ?? (data && data.badges !== null ? `${t('badges')}: ${data.badges}` : data?.trainer);
  return (
    <div className="menu-side" data-testid="team" data-tab={tab}>
      {located ? <Tabs tabs={[{ id: 'party', label: t('party') }, { id: 'here', label: t('compHere') }]} active={tab} keys={keys} onTab={onTab} onStep={other} /> : <h2 className="side-title">{t('party')}</h2>}
      {message ? <p className="card-empty">{t(message)}</p> : data && (
        <ul ref={list} className="cards">
          {tab === 'party' ? data.party.map((mon, position) => <li key={mon.index}><MonCard mon={mon} active={position === index} onClick={() => onPick(position)} /></li>)
            : wild.map(({ entry, places, caught }, position) => (
              <li key={entry.species}>
                <button type="button" tabIndex={-1} className={`card ${position === index ? 'is-active' : ''}`} onClick={() => onPick(position)}>
                  <span><strong>{entry.name}</strong><span className="card-note">{methods(places, t)}</span></span>
                  <SpeciesIcon species={entry.species} name={entry.name} />
                  <small>{t('level')} {levels(places)}<br /><i className="ball" data-caught={caught} title={t(caught ? 'dexIsCaught' : 'dexIsMissing')} /></small>
                </button>
              </li>
            ))}
        </ul>
      )}
      {tab === 'here' && <SavedNote data={data} />}
      {data && (
        <p className="card-foot">
          <span>{tab === 'party' && data.live === false ? t('compSaved') : place}</span>
          <span>{tab === 'party' ? `₽ ${data.money.toLocaleString(language)}` : wild.length > 0 && t('areaCaught', { count: wild.filter(item => item.caught).length, total: wild.length })}</span>
        </p>
      )}
    </div>
  );
}

const methods = (places: DexPlace[], t: (key: TextKey) => string) => capital([...new Set(places.map(place => {
  const key = placeKey(place.method);
  return isTextKey(key) ? t(key) : t('compWalking');
}))].join(' · '));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Ficha de um Pokémon da área: tipos e como ele aparece. */
export function WildDetails({ wild: { entry, places, caught } }: { wild: Wild }) {
  const { t } = useI18n();
  return (
    <div className="mon">
      <SpeciesIcon species={entry.species} name={entry.name} />
      <h3>{entry.name}</h3>
      <p>{t(caught ? 'dexIsCaught' : 'dexIsMissing')}</p>
      <p className="type-row">{entry.types.map(type => <TypeBadge key={type} type={type} />)}</p>
      <dl>{places.map(place => <div key={place.method}><dt>{methods([place], t)}</dt><dd>{t('level')} {levels([place])}</dd></div>)}</dl>
    </div>
  );
}
