import type { PokemonInfo } from '../domain/bridge';
import { useI18n, type TextKey } from '../domain/i18n';
import type { Language } from '../domain/settings';
import abilities from '../data/abilities.json';
import traits from '../data/traits.json';
import { Gender, Health } from './MonCard';
import { PokemonIcon } from './PokemonIcon';
import { TypeBadge } from './TypeBadge';
import { Tabs } from './ui';

export const SHEET_CARDS = ['summary', 'battle'] as const;
export type SheetCard = (typeof SHEET_CARDS)[number];
export const otherCard = (card: SheetCard): SheetCard => (card === 'summary' ? 'battle' : 'summary');

const STATS: TextKey[] = ['statHp', 'statAttack', 'statDefense', 'statSpAttack', 'statSpDefense', 'statSpeed'];
const OLD_STATS: TextKey[] = ['statHp', 'statAttack', 'statDefense', 'statSpecial', 'statSpeed'];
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
        <header className="sheet-head">
          <PokemonIcon pokemon={mon} />
          <div>
            <h3>{mon.nickname}{mon.shiny && ' ✨'} <small>{t('level')} {mon.level}</small> <Gender value={mon.gender} /></h3>
            <p>{!mon.egg && <><small>Nº {String(mon.species).padStart(3, '0')}</small> {mon.name}</>}</p>
            {mon.types && <p className="sheet-types">{mon.types.map(type => <TypeBadge key={type} type={type} />)}</p>}
          </div>
        </header>
        {card === 'summary' ? <Summary mon={mon} /> : <Battle mon={mon} />}
      </div>
    </>
  );
}

function Summary({ mon }: { mon: PokemonInfo }) {
  const { language, t } = useI18n();
  const { sheet } = mon;
  const number = (value: number) => value.toLocaleString(language);
  const facts = [[t('trainer'), mon.trainer], ['ID', sheet?.trainerId], [t('heldItem'), mon.item ?? t('noItem')], [t('ball'), sheet?.ball]];
  const names = sheet?.stats.length === 5 ? OLD_STATS : STATS;
  const met = sheet && [sheet.metDate && new Date(`${sheet.metDate}T00:00`).toLocaleDateString(language), sheet.metPlace,
    sheet.hatched ? t('metEgg') : sheet.metLevel > 0 && t('metLevel', { level: sheet.metLevel })].filter(Boolean).join(' · ');
  const trait = sheet?.trait == null ? null : language === 'pt-BR' ? `${traits[sheet.trait]}.` : sheet.traitText;
  return (
    <>
      <Health mon={mon} />
      {sheet && (
        <div className="sheet-exp">
          <p><span>{t('experience')}</span><b>{number(sheet.exp)}</b></p>
          <i><i style={{ width: `${sheet.expNext ? ((sheet.exp - sheet.expLevel) / (sheet.expNext - sheet.expLevel)) * 100 : 100}%` }} /></i>
          <p>{sheet.expNext ? <><span>{t('toLevel', { level: mon.level + 1 })}</span><b>{number(sheet.expNext - sheet.exp)}</b></> : <span>{t('maxLevel')}</span>}</p>
        </div>
      )}
      <dl>{facts.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {(met || mon.nature || trait) && (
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
      )}
    </>
  );
}

function Battle({ mon }: { mon: PokemonInfo }) {
  const { language, t } = useI18n();
  const { sheet } = mon;
  const names = sheet?.stats.length === 5 ? OLD_STATS : STATS;
  const description = sheet && abilityText(sheet.abilityId, language);
  return (
    <>
      {sheet && (
        <section>
          <h4>{t('stats')}</h4>
          <ul className="sheet-stats">
            {sheet.stats.map((value, index) => (
              <li key={names[index]} className={index === sheet.up ? 'is-up' : index === sheet.down ? 'is-down' : ''}>
                <span>{t(names[index])}{index === sheet.up ? ' ▲' : index === sheet.down ? ' ▼' : ''}</span>
                <i><i style={{ width: `${(value / fullBar(sheet.stats)) * 100}%` }} /></i><b>{value}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
      {mon.ability && <section><h4>{t('ability')}</h4><p><b>{mon.ability}</b></p>{description && <p>{description}</p>}</section>}
      {mon.moves && mon.moves.length > 0 && (
        <section>
          <h4>{t('moves')}</h4>
          <ul className="sheet-moves">{mon.moves.map(move => <li key={move.name}><TypeBadge type={move.type} /><span>{move.name}</span><small>PP {move.pp}/{move.maxPp}</small></li>)}</ul>
        </section>
      )}
    </>
  );
}
