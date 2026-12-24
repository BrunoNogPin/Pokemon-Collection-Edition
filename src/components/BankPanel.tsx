import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { LAUNCHER_BOXES, type MoveWarning, type PokemonBox, type PokemonInfo, type SavedBoxes, type TrainerCard } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { moveWarning, saveMessage } from '../domain/saveMessages';
import { useI18n } from '../domain/i18n';
import { buttonName, type Command, type Device } from '../domain/input';
import type { AppSettings } from '../domain/settings';
import { PokemonIcon } from './PokemonIcon';
import { TypeBadge } from './TypeBadge';

export interface PanelHandle { command: (command: Command) => void }

interface BankProps {
  ref: Ref<PanelHandle>;
  settings: AppSettings;
  device: Device;
  cards: Record<string, TrainerCard> | null;
  /** Jogo escolhido na biblioteca: é o primeiro a aparecer. */
  gameId: string;
  onBack: () => void;
  onSavesChanged: () => void;
}

const COLUMNS = 6;
const PARTY_SIZE = 6;
const PARTY = -1;
const GENDERS = ['♂', '♀', ''];
type Side = 0 | 1;
/** Linha escolhida: jogo, caixa ou uma casa da grade. */
type Row = 'game' | 'box' | 'grid';
interface Panel { gameId: string; box: number }
interface Cursor { side: Side; row: Row; index: number }
interface Question { yes: boolean; adapted: boolean; warnings: MoveWarning[] }

const games = catalog.flatMap(group => group.games);
const wrap = (value: number, length: number) => ((value % length) + length) % length;
// As caixas do launcher não têm equipe.
const firstBox = (gameId: string) => (gameId === LAUNCHER_BOXES ? 0 : PARTY);

export function BankPanel({ ref, settings, device, cards, gameId, onBack, onSavesChanged }: BankProps) {
  const { t } = useI18n();
  const available = games.filter(game => cards?.[game.id]).map(game => game.id);
  const places = [LAUNCHER_BOXES, ...available];
  const [panels, setPanels] = useState<[Panel, Panel] | null>(null);
  const [boxes, setBoxes] = useState<Record<string, SavedBoxes>>({});
  const [cursor, setCursor] = useState<Cursor>({ side: 0, row: 'grid', index: 0 });
  const [asking, setAsking] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const { paths, language } = settings;

  useEffect(() => {
    if (panels || available.length === 0) return;
    setPanels([{ gameId: available.includes(gameId) ? gameId : available[0], box: PARTY }, { gameId: LAUNCHER_BOXES, box: 0 }]);
  }, [panels, available, gameId]);

  const load = useCallback(async (id: string) => {
    const data = await window.launcher?.boxes({ paths, language, gameId: id });
    if (data) setBoxes(current => ({ ...current, [id]: data }));
  }, [paths, language]);
  const [left, right] = [panels?.[0].gameId, panels?.[1].gameId];
  useEffect(() => { if (left) void load(left); }, [left, load]);
  useEffect(() => { if (right) void load(right); }, [right, load]);

  if (!cards || (panels === null && available.length > 0)) return <section className="bank" data-testid="bank"><p className="bank-empty">{t('bankLoading')}</p><PanelKeys ref={ref} onBack={onBack} /></section>;
  if (!panels) return <section className="bank" data-testid="bank"><h2>Pokémon Bank</h2><p className="bank-empty">{t('bankNeedsSaves')}</p><PanelKeys ref={ref} onBack={onBack} /></section>;

  const contents = (panel: Panel): PokemonBox => {
    const save = boxes[panel.gameId];
    if (panel.box === PARTY) return { name: t('party'), size: PARTY_SIZE, mons: save?.party ?? [] };
    const box = save?.boxes[panel.box] ?? { name: '…', size: 30, mons: [] };
    return panel.gameId === LAUNCHER_BOXES ? { ...box, name: t('launcherBox', { number: String(panel.box + 1) }) } : box;
  };
  const view = panels.map(contents) as [PokemonBox, PokemonBox];
  const other = (side: Side): Side => (side === 0 ? 1 : 0);
  const titleOf = (side: Side) => (panels[side].gameId === LAUNCHER_BOXES ? t('launcherBoxes') : games.find(game => game.id === panels[side].gameId)?.title ?? '');
  const chosen = cursor.row === 'grid' ? view[cursor.side].mons.find(pokemon => pokemon.index === cursor.index) : undefined;
  const destination = titleOf(other(cursor.side));

  const setPanel = (side: Side, patch: Partial<Panel>) => {
    setPanels(current => current && (current.map((panel, index) => (index === side ? { ...panel, ...patch } : panel)) as [Panel, Panel]));
    setStatus('');
  };
  const changeGame = (side: Side, step: number) => {
    // Pula o jogo que já está do outro lado.
    const choices = places.filter(id => id !== panels[other(side)].gameId);
    const next = choices[wrap(choices.indexOf(panels[side].gameId) + step, choices.length)];
    if (next !== panels[side].gameId) setPanel(side, { gameId: next, box: firstBox(next) });
  };
  const changeBox = (side: Side, step: number) => {
    const first = firstBox(panels[side].gameId);
    const count = (boxes[panels[side].gameId]?.boxes.length ?? 0) - first;
    if (count > 0) setPanel(side, { box: wrap(panels[side].box - first + step, count) + first });
  };

  const send = async (pokemon: PokemonInfo, side: Side, dryRun: boolean) => {
    if (busy) return;
    setBusy(true);
    setAsking(null);
    setStatus('');
    const from = panels[side];
    const to = panels[other(side)];
    try {
      const result = await window.launcher?.movePokemon({
        paths, language, dryRun,
        from: { gameId: from.gameId, box: from.box, index: pokemon.index, species: pokemon.species },
        to: { gameId: to.gameId, box: Math.max(0, to.box) },
      });
      if (!result?.ok) setStatus(saveMessage(result, t));
      else if (dryRun) setAsking({ yes: true, adapted: result.adapted === true, warnings: result.warnings ?? [] });
      else {
        await Promise.all([load(from.gameId), load(to.gameId)]);
        setPanel(other(side), { box: result.box ?? 0 });
        setStatus(t('bankMoved', { pokemon: pokemon.nickname, game: titleOf(other(side)) }));
        onSavesChanged();
      }
    } catch {
      setStatus(t('save_UNEXPECTED'));
    } finally {
      setBusy(false);
    }
  };

  const moveCursor = (command: Command) => {
    const { side, row, index } = cursor;
    const size = view[side].size;
    setStatus('');
    if (row !== 'grid') {
      if (command === 'left' || command === 'right') (row === 'game' ? changeGame : changeBox)(side, command === 'left' ? -1 : 1);
      if (command === 'up') setCursor({ side, row: 'game', index: 0 });
      if (command === 'down') setCursor({ side, row: row === 'game' ? 'box' : 'grid', index: 0 });
      return;
    }
    const column = index % COLUMNS;
    if (command === 'up') setCursor(index < COLUMNS ? { side, row: 'box', index: 0 } : { side, row, index: index - COLUMNS });
    if (command === 'down' && index + COLUMNS < size) setCursor({ side, row, index: index + COLUMNS });
    // Passar da borda leva ao outro jogo.
    const crossing = (command === 'right' && side === 0 && (column === COLUMNS - 1 || index === size - 1)) || (command === 'left' && side === 1 && column === 0);
    if (crossing) {
      const next = other(side);
      const target = Math.floor(index / COLUMNS) * COLUMNS + (next === 1 ? 0 : COLUMNS - 1);
      setCursor({ side: next, row, index: target < view[next].size ? target : next === 1 ? 0 : Math.min(COLUMNS, view[next].size) - 1 });
    } else if (command === 'left' && column > 0) setCursor({ side, row, index: index - 1 });
    else if (command === 'right' && column < COLUMNS - 1 && index + 1 < size) setCursor({ side, row, index: index + 1 });
  };

  const command = (value: Command) => {
    if (busy) return;
    if (asking) {
      if (value === 'back') setAsking(null);
      else if (value === 'left' || value === 'right') setAsking({ ...asking, yes: !asking.yes });
      else if (value === 'confirm') { if (asking.yes && chosen) void send(chosen, cursor.side, false); else setAsking(null); }
      return;
    }
    if (value === 'back') onBack();
    else if (value === 'confirm') {
      if (chosen) void send(chosen, cursor.side, true);
      else if (cursor.row !== 'grid') setCursor({ side: other(cursor.side), row: cursor.row, index: 0 });
    } else moveCursor(value);
  };
  const confirmName = device === 'keyboard' ? 'Enter' : buttonName(device, 0);

  const side = (side: Side) => (
    <div className={`bank-side ${cursor.side === side ? 'is-current' : ''}`} data-testid={`bank-${side}`}>
      {(['game', 'box'] as const).map(row => {
        const change = row === 'game' ? changeGame : changeBox;
        const active = cursor.side === side && cursor.row === row;
        return (
          <div key={row} className={`bank-picker ${active ? 'is-active' : ''}`} data-row={row}>
            <button type="button" tabIndex={-1} aria-label={t('previous')} onClick={() => { setCursor({ side, row, index: 0 }); change(side, -1); }}>‹</button>
            <strong>{row === 'game' ? titleOf(side) : view[side].name}{row === 'box' && <small> {view[side].mons.length}/{view[side].size}</small>}</strong>
            <button type="button" tabIndex={-1} aria-label={t('next')} onClick={() => { setCursor({ side, row, index: 0 }); change(side, 1); }}>›</button>
          </div>
        );
      })}
      <div className="bank-grid">
        {Array.from({ length: view[side].size }, (_, index) => {
          const pokemon = view[side].mons.find(entry => entry.index === index);
          const active = cursor.side === side && cursor.row === 'grid' && cursor.index === index;
          return (
            <button
              key={index}
              type="button"
              tabIndex={-1}
              className={active ? 'is-active' : ''}
              aria-label={pokemon ? `${pokemon.name} ${pokemon.level}` : t('emptySlot')}
              onClick={() => { if (busy) return; setCursor({ side, row: 'grid', index }); setStatus(''); if (pokemon) void send(pokemon, side, true); }}
            >
              {pokemon && <PokemonIcon pokemon={pokemon} />}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <section className="bank" data-testid="bank">
      <PanelKeys ref={ref} onCommand={command} />
      <h2>{t('bankTitle')}</h2>
      <div className="bank-sides">
        {side(0)}
        <aside className="bank-mon" data-testid="bank-mon">
          {chosen ? <PokemonSummary pokemon={chosen} /> : <p>{t(cursor.row === 'grid' ? 'bankTip' : 'bankPickTip')}</p>}
          <span className="bank-arrow" aria-hidden="true">{cursor.side === 0 ? '→' : '←'}</span>
        </aside>
        {side(1)}
      </div>
      <p className="bank-status" role="status">
        {busy ? t('bankMoving') : status || (chosen
          ? <button type="button" tabIndex={-1} onClick={() => void send(chosen, cursor.side, true)}>{`${confirmName}: ${t('bankMoveTo', { game: destination })}`}</button>
          : t('bankSafe'))}
      </p>
      {asking && chosen && (
        <div className="bank-ask" role="dialog" aria-label={t('bankAsk', { pokemon: chosen.nickname, game: destination })}>
          <div>
            <PokemonIcon pokemon={chosen} />
            <h3>{t('bankAsk', { pokemon: chosen.nickname, game: destination })}</h3>
            {asking.adapted && <p>{t('bankAdapted')}</p>}
            {asking.warnings.length > 0 && <ul>{asking.warnings.map(warning => <li key={warning.code}>{moveWarning(warning, t)}</li>)}</ul>}
            <p className="bank-note">{t('bankStates')}</p>
            <p className="bank-answers">
              <button type="button" tabIndex={-1} className={asking.yes ? 'is-active' : ''} onClick={() => void send(chosen, cursor.side, false)}>{t('bankMove')}</button>
              <button type="button" tabIndex={-1} className={asking.yes ? '' : 'is-active'} onClick={() => setAsking(null)}>{t('cancel')}</button>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function PokemonSummary({ pokemon }: { pokemon: PokemonInfo }) {
  const { t } = useI18n();
  const facts = ([['nature', pokemon.nature], ['ability', pokemon.ability], ['heldItem', pokemon.item], ['trainer', pokemon.trainer]] as const).filter(([, value]) => value);
  return (
    <>
      <PokemonIcon pokemon={pokemon} />
      <h3>{pokemon.nickname}{pokemon.shiny && <span title="Shiny"> ✨</span>}</h3>
      <p>{pokemon.name} {GENDERS[pokemon.gender ?? 2]} · {t('level')} {pokemon.level}</p>
      {pokemon.types && <p className="type-row">{pokemon.types.map(type => <TypeBadge key={type} type={type} />)}</p>}
      <dl>{facts.map(([key, value]) => <div key={key}><dt>{t(key)}</dt><dd>{value}</dd></div>)}</dl>
      {pokemon.moves && <ul>{pokemon.moves.map(move => <li key={move}>{move}</li>)}</ul>}
    </>
  );
}

/** Liga os comandos de teclado e controle à tela em exibição. */
function PanelKeys({ ref, onCommand, onBack }: { ref: Ref<PanelHandle>; onCommand?: (command: Command) => void; onBack?: () => void }) {
  useImperativeHandle(ref, () => ({ command: value => (onCommand ? onCommand(value) : value === 'back' && onBack?.()) }));
  return null;
}
