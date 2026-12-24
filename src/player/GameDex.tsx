import { useCallback, useEffect, useMemo, useState, type Ref } from 'react';
import type { DexEntry } from '../domain/bridge';
import { useI18n } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import { HintBar, keyNames } from '../components/ui';
import { DexPlaces, DexView } from '../components/DexView';

const MAX_PLACES = 6;
const MAX_MOVES = 12;

/** Pokédex do jogo aberto, com o que já foi visto e capturado até este momento. */
export function GameDex({ ref, dex, guide, device, onBack }: {
  ref: Ref<{ command: (command: Command) => void }>;
  dex: { caught: Set<number>; seen: Set<number> };
  guide: () => Promise<DexEntry[] | null>;
  device: Device;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const [entries, setEntries] = useState<DexEntry[] | null>(null);
  const [species, setSpecies] = useState(0);
  useEffect(() => { void guide().then(next => setEntries(next ?? [])); }, [guide]);
  const list = useMemo(() => (entries ?? []).map(({ species, name, types }) => ({
    species, name, types, state: dex.caught.has(species) ? 'caught' as const : dex.seen.has(species) ? 'seen' as const : 'none' as const,
  })), [entries, dex]);
  const select = useCallback((next: number) => setSpecies(next), []);
  const entry = entries?.find(item => item.species === species);
  if (!entries) return <section className="menu"><p className="card-empty">{t('bankMoving')}</p></section>;
  return (
    <section className="menu menu-dex" data-page="dex">
    <DexView ref={ref} list={list} device={device} entry={entry} onSelect={select} onBack={onBack}>
      {entry && (
        <div className="dex-facts">
          <h4>{t('dexWhere')}</h4>
          <DexPlaces entry={entry} limit={MAX_PLACES} />
          <h4>{t('dexMoves')}</h4>
          <p>{entry.moves.filter(move => move.level > 1).slice(0, MAX_MOVES).map(move => `${move.level} ${move.move}`).join(' · ') || '—'}</p>
        </div>
      )}
    </DexView>
      <HintBar device={device} hints={[{ keys: keyNames(device, [0], ['Enter']), label: t('hintFilters') }, { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: onBack }]} />
    </section>
  );
}
