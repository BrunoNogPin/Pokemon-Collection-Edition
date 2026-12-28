import { useCallback, useEffect, useMemo, useState, type Ref } from 'react';
import type { DexEntry, DexOverview, TrainerCard } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { gameAreas, launcherAreas, type DexSpecies } from '../domain/dex';
import { useI18n } from '../domain/i18n';
import type { Device } from '../domain/input';
import type { AppSettings } from '../domain/settings';
import type { PanelHandle } from './BankPanel';
import type { Hint } from './ui';
import { DexPlaces, DexView } from './DexView';

const DETAIL_DELAY_MS = 90; // só busca a ficha quando a seleção para
const MAX_PLACES = 2;
const MAX_GAME_PLACES = 8;
const LAUNCHER = 'launcher';
const games = catalog.flatMap(group => group.games.map(game => ({ ...game, generation: group.generation })));

/** Pokédex do launcher, que junta as caixas e todos os saves, ou a de um jogo só. */
export function DexPanel({ ref, settings, device, cards, onHints }: { ref: Ref<PanelHandle>; settings: AppSettings; device: Device; cards: Record<string, TrainerCard> | null; onHints: (hints: Hint[] | null) => void }) {
  const { t } = useI18n();
  const [overview, setOverview] = useState<DexOverview | null>(null);
  const [scope, setScope] = useState(LAUNCHER);
  const [species, setSpecies] = useState(0);
  const [details, setDetails] = useState<Record<string, DexEntry>>({});
  const { paths, language } = settings;
  const game = games.find(entry => entry.id === scope);

  useEffect(() => { void window.launcher?.dex({ paths, language }).then(setOverview); }, [paths, language, cards]);
  useEffect(() => {
    if (!species || !cards) return;
    let current = true;
    const timer = window.setTimeout(() => {
      const gameIds = scope === LAUNCHER ? Object.keys(cards) : [scope];
      void window.launcher?.guide({ language, gameIds, species }).then(next => { if (current) setDetails(next ?? {}); });
    }, DETAIL_DELAY_MS);
    return () => { current = false; window.clearTimeout(timer); };
  }, [species, cards, language, scope]);

  const list = useMemo((): DexSpecies[] => {
    const caught = new Set(game ? overview?.caught[game.id] : overview?.registered);
    const seen = new Set(game ? overview?.seen[game.id] : Object.values(overview?.seen ?? {}).flat());
    const old = game ? overview?.oldTypes[game.generation] : undefined;
    return (overview?.species ?? []).map(item => ({
      ...item, giants: !game || game.id === 'sword' || game.id === 'shield', forms: overview?.forms?.[item.species]?.filter(form => !game || form.games.includes(game.id)), types: old?.[item.species] ?? item.types, state: caught.has(item.species) ? 'caught' : seen.has(item.species) ? 'seen' : 'none',
    }));
  }, [overview, game]);
  const last = overview?.species.at(-1)?.species ?? 0;
  const areas = useMemo(() => (game ? gameAreas(game.id, game.generation) : launcherAreas(last)), [game, last]);
  // Primeiro os jogos que têm save.
  const scopes = useMemo(() => {
    const saved = (id: string) => (cards?.[id] ? 0 : 1);
    return [{ id: LAUNCHER, label: t('launcherDex') }, ...[...games].sort((a, b) => saved(a.id) - saved(b.id)).map(entry => ({ id: entry.id, label: entry.title }))];
  }, [cards, t]);

  // Primeiro a descrição do jogo aberto ou, na do launcher, as dos jogos com save, do mais novo ao mais antigo.
  const flavorsFrom = useMemo(() => (game ? [game.id] : games.filter(entry => cards?.[entry.id]).map(entry => entry.id).reverse()), [game, cards]);
  const select = useCallback((next: number) => setSpecies(next), []);
  const entries = games.filter(entry => (!game || entry.id === game.id) && details[entry.id]?.species === species).map(entry => ({ game: entry, entry: details[entry.id] }));
  const owners = games.filter(entry => overview?.caught[entry.id]?.includes(species));

  return (
    <DexView
      ref={ref} themeId={game?.id} title={game?.title ?? t('launcherDex')} list={list} areas={areas} device={device} generation={game?.generation} flavorsFrom={flavorsFrom} entry={entries.at(-1)?.entry}
      scopes={scopes} scope={scope} onScope={setScope} note={game && cards && !cards[game.id] ? t('dexNoSave') : undefined}
      onSelect={select} onHints={onHints}
    >
      <div className="dex-facts">
        {!game && owners.length > 0 && <><h4>{t('dexOwners')}</h4><p>{owners.map(entry => entry.version).join(' · ')}</p></>}
        {entries.length > 0 && <h4>{t('dexWhere')}</h4>}
        {game ? entries.map(({ entry }) => <DexPlaces key={game.id} entry={entry} limit={MAX_GAME_PLACES} />) : (
          <>
            {entries.filter(({ entry }) => entry.places.length > 0).map(({ game: { id, version }, entry }) => {
              const places = [...new Set(entry.places.map(place => place.location))];
              return <p key={id}><strong>{version}:</strong> {places.slice(0, MAX_PLACES).join(', ')}{places.length > MAX_PLACES && ` +${places.length - MAX_PLACES}`}</p>;
            })}
            {entries.length > 0 && entries.every(({ entry }) => entry.places.length === 0) && <p>{t('dexNoPlace')}</p>}
          </>
        )}
      </div>
    </DexView>
  );
}
