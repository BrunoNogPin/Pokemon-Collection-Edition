import { useCallback, useEffect, useMemo, useState, type Ref } from 'react';
import type { DexEntry, DexOverview, TrainerCard } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { useI18n } from '../domain/i18n';
import type { Device } from '../domain/input';
import type { AppSettings } from '../domain/settings';
import type { PanelHandle } from './BankPanel';
import { DexView } from './DexView';

const DETAIL_DELAY_MS = 180; // só busca a ficha quando a seleção para
const MAX_PLACES = 2;
const games = catalog.flatMap(group => group.games);

/** Pokédex do launcher: junta as caixas do launcher e a de todos os saves. */
export function DexPanel({ ref, settings, device, cards, onBack }: { ref: Ref<PanelHandle>; settings: AppSettings; device: Device; cards: Record<string, TrainerCard> | null; onBack: () => void }) {
  const { t } = useI18n();
  const [overview, setOverview] = useState<DexOverview | null>(null);
  const [species, setSpecies] = useState(0);
  const [details, setDetails] = useState<Record<string, DexEntry>>({});
  const { paths, language } = settings;

  useEffect(() => { void window.launcher?.dex({ paths, language }).then(setOverview); }, [paths, language, cards]);
  useEffect(() => {
    if (!species || !cards) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void window.launcher?.guide({ language, gameIds: Object.keys(cards), species }).then(next => { if (current) setDetails(next ?? {}); });
    }, DETAIL_DELAY_MS);
    return () => { current = false; window.clearTimeout(timer); };
  }, [species, cards, language]);

  const list = useMemo(() => {
    const registered = new Set(overview?.registered);
    return (overview?.species ?? []).map(item => ({ ...item, state: registered.has(item.species) ? 'caught' as const : 'none' as const }));
  }, [overview]);
  const select = useCallback((next: number) => setSpecies(next), []);
  const entries = games.filter(game => details[game.id]?.species === species).map(game => ({ game, entry: details[game.id] }));
  const owners = games.filter(game => overview?.caught[game.id]?.includes(species));

  return (
    <DexView ref={ref} title={t('launcherDex')} list={list} device={device} entry={entries.at(-1)?.entry} onSelect={select} onBack={onBack}>
      <div className="dex-facts">
        {owners.length > 0 && <><h4>{t('dexOwners')}</h4><p>{owners.map(game => game.version).join(' · ')}</p></>}
        {entries.length > 0 && <h4>{t('dexWhere')}</h4>}
        {entries.filter(({ entry }) => entry.places.length > 0).map(({ game, entry }) => {
          const places = [...new Set(entry.places.map(place => place.location))];
          return <p key={game.id}><strong>{game.version}:</strong> {places.slice(0, MAX_PLACES).join(', ')}{places.length > MAX_PLACES && ` +${places.length - MAX_PLACES}`}</p>;
        })}
        {entries.length > 0 && entries.every(({ entry }) => entry.places.length === 0) && <p>{t('dexNoPlace')}</p>}
      </div>
    </DexView>
  );
}
