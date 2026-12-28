import type { MonSheetData, MoveSlot, PokemonInfo } from '../domain/bridge';
import { useI18n, type TextKey } from '../domain/i18n';
import type { Language } from '../domain/settings';
import abilities from '../data/abilities.json';
import moveData from '../data/moves.json';
import traits from '../data/traits.json';
import { Gender, Health } from './MonCard';
import { PokemonIcon } from './PokemonIcon';
import { TypeBadge, typeNames } from './TypeBadge';
import { Tabs } from './ui';

export const SHEET_CARDS = ['summary', 'battle'] as const;
export type SheetCard = (typeof SHEET_CARDS)[number];
export const otherCard = (card: SheetCard): SheetCard => (card === 'summary' ? 'battle' : 'summary');

const STATS: TextKey[] = ['statHp', 'statAttack', 'statDefense', 'statSpAttack', 'statSpDefense', 'statSpeed'];
const OLD_STATS: TextKey[] = ['statHp', 'statAttack', 'statDefense', 'statSpecial', 'statSpeed'];
export const statNames = (sheet?: MonSheetData | null) => (sheet?.stats.length === 5 ? OLD_STATS : STATS);
/** Valor que enche a barra: a de cada Pokémon cresce com o maior atributo dele, para um de nível baixo não parecer vazio. */
const fullBar = (stats: number[]) => Math.max(...stats) * 1.05;
const TEXT_ORDER: Language[] = ['pt-BR', 'en', 'es', 'ja'];
const abilityText = (id: number, language: Language) => (abilities as Record<string, string[]>)[id]?.[TEXT_ORDER.indexOf(language)];

interface SheetProps {
  mon: PokemonInfo;
  card: SheetCard;
  /** Botões que trocam de cartão. */
  keys: string[];
  onCard: (card: SheetCard) => void;
}

/** Ficha completa em dois cartões: quem ele é e como ele luta. */
export function MonSheet({ mon, card, keys, onCard }: SheetProps) {
  const { t } = useI18n();
  return (
    <>
      <Tabs
        tabs={[{ id: 'summary', label: t('sheetSummary') }, { id: 'battle', label: t('sheetBattle') }]}
        active={card} keys={keys} onTab={onCard} onStep={() => onCard(otherCard(card))}
      />
      <div className="panel sheet" data-testid="mon-details" data-card={card}>
        <Head mon={mon} />
        {card === 'summary' ? <Summary mon={mon} /> : <Battle mon={mon} />}
      </div>
    </>
  );
}

/** A ficha inteira numa coluna só, sem cartões (Bank). */
export function MonColumn({ mon }: { mon: PokemonInfo }) {
  return (
    <div className="sheet sheet-full" data-testid="mon-details">
      <Head mon={mon} />
      <Health mon={mon} />
      <Battle mon={mon} />
      <Experience mon={mon} />
      <Facts mon={mon} />
      <Met mon={mon} />
    </div>
  );
}

function Head({ mon }: { mon: PokemonInfo }) {
  const { t } = useI18n();
  return (
    <header className="sheet-head">
      <PokemonIcon pokemon={mon} />
      <div>
        <h3>{mon.nickname}{mon.shiny && ' ✨'} <span className="together"><small>{t('level')} {mon.level}</small> <Gender value={mon.gender} /></span></h3>
        <p>{!mon.egg && <><small>Nº {String(mon.species).padStart(3, '0')}</small> {mon.name}</>}</p>
        {mon.types && <p className="sheet-types">{mon.types.map(type => <TypeBadge key={type} type={type} />)}</p>}
      </div>
    </header>
  );
}

function Summary({ mon }: { mon: PokemonInfo }) {
  return <><Health mon={mon} /><Experience mon={mon} /><Facts mon={mon} /><Met mon={mon} /></>;
}

function Experience({ mon: { level, sheet } }: { mon: PokemonInfo }) {
  const { language, t } = useI18n();
  if (!sheet) return null;
  const number = (value: number) => value.toLocaleString(language);
  return (
    <div className="sheet-exp">
      <p><span>{t('experience')}</span><b>{number(sheet.exp)}</b></p>
      <i><i style={{ width: `${sheet.expNext ? ((sheet.exp - sheet.expLevel) / (sheet.expNext - sheet.expLevel)) * 100 : 100}%` }} /></i>
      <p>{sheet.expNext ? <><span>{t('toLevel', { level: level + 1 })}</span><b>{number(sheet.expNext - sheet.exp)}</b></> : <span>{t('maxLevel')}</span>}</p>
    </div>
  );
}

/** Idiomas na ordem da franquia; o 6 nunca foi usado. */
const ORIGIN_LANGUAGES = ['', 'ja', 'en', 'fr', 'it', 'de', '', 'es', 'ko', 'zh-Hans', 'zh-Hant'];

function Facts({ mon }: { mon: PokemonInfo }) {
  const { language, t } = useI18n();
  const { sheet } = mon;
  const code = ORIGIN_LANGUAGES[sheet?.language ?? 0];
  const spoken = code && new Intl.DisplayNames([language], { type: 'language' }).of(code);
  const type = (value?: number | null) => (value == null ? null : typeNames(language)[value] ?? null);
  const facts: [string, string | number | null | undefined | false][] = [
    [t('trainer'), mon.trainer], ['ID', sheet?.trainerId], [t('originGame'), sheet?.game ?? (sheet && sheet.format < 3 ? t('notRecorded') : null)], [t('originLanguage'), spoken && spoken.charAt(0).toUpperCase() + spoken.slice(1)],
    [t('heldItem'), mon.item ?? t('noItem')], [t('ball'), sheet?.ball], [t('friendship'), sheet?.friendship], [t('teraType'), type(sheet?.tera)], [t('hiddenPower'), type(sheet?.hiddenPower)],
    [t('ribbons'), sheet?.ribbons || null], [t('eventMon'), sheet?.event && t('yes')], [t('alphaMon'), sheet?.alpha && t('yes')],
  ];
  return <dl>{facts.map(([label, value]) => value !== null && value !== undefined && value !== false && value !== '' && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function Met({ mon }: { mon: PokemonInfo }) {
  const { language, t } = useI18n();
  const { sheet } = mon;
  const names = statNames(sheet);
  const met = sheet && [sheet.metDate && new Date(`${sheet.metDate}T00:00`).toLocaleDateString(language), sheet.metPlace,
    sheet.hatched ? t('metEgg') : sheet.metLevel > 0 && t('metLevel', { level: sheet.metLevel })].filter(Boolean).join(' · ');
  const trait = sheet?.trait == null ? null : language === 'pt-BR' ? `${traits[sheet.trait]}.` : sheet.traitText;
  if (!met && !mon.nature && !trait) return null;
  return (
    <section>
      <h4>{t('met')}</h4>
      {met && <p>{met}</p>}
      {mon.nature && (
        <p>{t('nature')} <b>{mon.nature}</b>{sheet && sheet.up !== null && sheet.down !== null && (
          <>: <span className="is-up">{t(names[sheet.up])} ▲</span> <span className="is-down">{t(names[sheet.down])} ▼</span></>
        )}</p>
      )}
      {trait && <p>{trait}</p>}
    </section>
  );
}

function Battle({ mon }: { mon: PokemonInfo }) {
  const { language, t } = useI18n();
  const { sheet } = mon;
  const names = statNames(sheet);
  const description = sheet && abilityText(sheet.abilityId, language);
  return (
    <>
      {sheet && (
        <section>
          <h4>{t('stats')}<span><small>IV</small><small>{sheet.evKind}</small></span></h4>
          <ul className="sheet-stats">
            {sheet.stats.map((value, index) => (
              <li key={names[index]} className={index === sheet.up ? 'is-up' : index === sheet.down ? 'is-down' : ''}>
                <span>{t(names[index])}{index === sheet.up ? ' ▲' : index === sheet.down ? ' ▼' : ''}</span>
                <i><i style={{ width: `${(value / fullBar(sheet.stats)) * 100}%` }} /></i><b>{value}</b>
                <small data-best={sheet.ivs[index] === sheet.ivMax}>{sheet.ivs[index]}</small><small>{sheet.evs[index].toLocaleString(language)}</small>
              </li>
            ))}
          </ul>
          <p className="stats-note">{t('statsNote', { max: sheet.ivMax, kind: sheet.evKind })}</p>
        </section>
      )}
      {mon.ability && <section><h4>{t('ability')}</h4><p><b>{mon.ability}</b></p>{description && <p>{description}</p>}</section>}
      {mon.moves && mon.moves.length > 0 && (
        <section>
          <h4>{t('moves')}</h4>
          <ul className="sheet-moves">{mon.moves.map((move, index) => <Move key={index} move={move} format={sheet?.format ?? 9} />)}</ul>
        </section>
      )}
    </>
  );
}

type MoveRow = [kind: number, power: number, accuracy: number, old?: Record<string, number[]>];
const KINDS: TextKey[] = ['moveStatus', 'movePhysical', 'moveSpecial'];
const FIRST_SPECIAL_TYPE = 9; // até a 3ª geração, o tipo decide: de Fogo em diante é especial
/** Categoria, poder e precisão do golpe na geração em que o Pokémon está. */
export function moveFacts(id: number, type: number, format: number): { kind: TextKey; power: number; accuracy: number } | null {
  const row = (moveData as unknown as Record<string, MoveRow>)[id];
  if (!row) return null;
  const [power, accuracy] = row[3]?.[format] ?? [row[1], row[2]];
  const kind = row[0] === 1 ? 0 : format > 3 ? row[0] - 1 : type >= FIRST_SPECIAL_TYPE && type < 17 ? 2 : 1;
  return { kind: KINDS[kind], power, accuracy };
}

function Move({ move, format }: { move: MoveSlot; format: number }) {
  const { t } = useI18n();
  const facts = moveFacts(move.id, move.type, format);
  return (
    <li>
      <TypeBadge type={move.type} /><span>{move.name}</span><small>PP {move.pp}/{move.maxPp}</small>
      {facts && <p><em>{t(facts.kind)}</em>{facts.power > 1 && <span>{t('movePower')} <b>{facts.power}</b></span>}{facts.accuracy > 0 ? <span>{t('moveAccuracy')} <b>{facts.accuracy}</b></span> : facts.power > 1 && <span>{t('neverMisses')}</span>}</p>}
    </li>
  );
}
