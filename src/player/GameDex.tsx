import { useCallback, useEffect, useMemo, useState, type Ref } from 'react';
import type { DexEntry } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { useI18n } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import { HintBar, keyNames, type Hint } from '../components/ui';
import { DexPlaces, DexView } from '../components/DexView';

const MAX_PLACES = 6;
const MAX_MOVES = 12;

/** Pokédex do jogo aberto, com o que já foi visto e capturado até este momento. */
export function GameDex({ ref, gameId, dex, guide, device, onBack }: {
  ref: Ref<{ command: (command: Command) => void }>;
  gameId: string;
  dex: { caught: Set<number>; seen: Set<number> };
  guide: () => Promise<DexEntry[] | null>;
  device: Device;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const [sheetHints, setSheetHints] = useState<Hint[] | null>(null);
  const [entries, setEntries] = useState<DexEntry[] | null>(null);
  const [species, setSpecies] = useState(0);
  useEffect(() => { void guide().then(next => setEntries(next ?? [])); }, [guide]);
  const list = useMemo(() => (entries ?? []).map(({ species, name, types, stats, forms }) => ({
    species, name, types, stats, forms: forms ?? undefined, state: dex.caught.has(species) ? 'caught' as const : dex.seen.has(species) ? 'seen' as const : 'none' as const,
  })), [entries, dex]);
  const generation = catalog.find(group => group.games.some(game => game.id === gameId))?.generation;
  const flavorsFrom = useMemo(() => [gameId], [gameId]);
  const select = useCallback((next: number) => setSpecies(next), []);
  const entry = entries?.find(item => item.species === species);
  if (!entries) return <section className="menu"><p className="card-empty">{t('bankMoving')}</p></section>;
  return (
    <section className="menu menu-dex" data-page="dex">
    <DexView ref={ref} list={list} device={device} generation={generation} flavorsFrom={flavorsFrom} entry={entry} onSelect={select} onHints={setSheetHints} onBack={onBack}>
      {entry && (
        <div className="dex-facts">
          <h4>{t('dexWhere')}</h4>
          <DexPlaces entry={entry} limit={MAX_PLACES} />
          <h4>{t('dexMoves')}</h4>
          <p>{entry.moves.filter(move => move.level > 1).slice(0, MAX_MOVES).map(move => `${move.level} ${move.move}`).join(' · ') || '—'}</p>
        </div>
      )}
    </DexView>
      <HintBar device={device} hints={sheetHints ?? [{ keys: keyNames(device, [0], ['Enter']), label: t('dexSheet') }, { keys: keyNames(device, [3], ['R']), label: t('hintFilters') }, { keys: keyNames(device, [8], ['G']), label: t('hintFlavor') }, { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: onBack }]} />
    </section>
  );
}
