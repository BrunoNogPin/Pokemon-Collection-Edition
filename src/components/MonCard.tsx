import type { ReactNode } from 'react';
import type { PokemonInfo } from '../domain/bridge';
import { isTextKey, useI18n } from '../domain/i18n';
import { PokemonIcon } from './PokemonIcon';
import { TypeBadge } from './TypeBadge';

const GENDERS = ['♂', '♀'];
export function Gender({ value }: { value?: number }) {
  return value === undefined || !GENDERS[value] ? null : <span className="gender" data-gender={value}>{GENDERS[value]}</span>;
}

/** Barra de vida, só para quem está na equipe. */
export function Health({ mon }: { mon: PokemonInfo }) {
  const { t } = useI18n();
  if (!mon.maxHp) return null;
  const share = (mon.hp ?? 0) / mon.maxHp;
  const key = `status_${mon.status}`;
  return (
    <span className="health" data-level={share > 0.5 ? 'good' : share > 0.2 ? 'low' : 'bad'}>
      <i style={{ width: `${share * 100}%` }} />
      <b>{isTextKey(key) ? `${t(key)} · ` : ''}{mon.hp} / {mon.maxHp}</b>
    </span>
  );
}

/** Cartão de um Pokémon da equipe; children entra no lugar da barra de vida. */
export function MonCard({ mon, active, onClick, children }: { mon: PokemonInfo; active: boolean; onClick?: () => void; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <button type="button" tabIndex={-1} className={`card ${active ? 'is-active' : ''}`} onClick={onClick}>
      <span><strong>{mon.nickname}{mon.shiny && ' ✨'}</strong>{children ?? <Health mon={mon} />}</span>
      <PokemonIcon pokemon={mon} />
      <small>{t('level')} {mon.level} <Gender value={mon.gender} /></small>
    </button>
  );
}

/** Ficha completa de um Pokémon da equipe ou das caixas. */
export function MonDetails({ mon }: { mon: PokemonInfo }) {
  const { t } = useI18n();
  const renamed = mon.nickname.toLowerCase() !== mon.name.toLowerCase();
  const facts = [[t('nature'), mon.nature], [t('ability'), mon.ability], [t('heldItem'), mon.item], [t('trainer'), mon.trainer]];
  return (
    <div className="mon">
      <PokemonIcon pokemon={mon} />
      <h3>{mon.nickname}{mon.shiny && <span title="Shiny"> ✨</span>}</h3>
      <p>{renamed && `${mon.name} · `}{t('level')} {mon.level} <Gender value={mon.gender} /></p>
      {mon.types && <p className="type-row">{mon.types.map(type => <TypeBadge key={type} type={type} />)}</p>}
      <Health mon={mon} />
      <dl>{facts.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {mon.moves && mon.moves.length > 0 && <ul>{mon.moves.map(move => <li key={move.name}>{move.name}</li>)}</ul>}
    </div>
  );
}
