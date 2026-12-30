
 import { groupTexts, useI18n, type TextKey } from '../domain/i18n';
import { orderedGroups, selectedGame, type Selection } from '../domain/catalog';
import { gameArt } from '../domain/art';
import { Scenery, MascotMark } from './Scenery';
import { GameDetails } from './GameDetails';
import { PlayAction, type PlayHandle } from './PlayAction';
import { BankPanel, type PanelHandle } from './BankPanel';
import { DexPanel } from './DexPanel';
import { TradePanel, type AskTrade } from './TradePanel';
import type { TradeView } from '../domain/trade';
import { MapPanel } from './MapPanel';
import { ImportSave, TrainerCard, type ImportHandle } from './TrainerCard';
import type { TrainerCard as Card } from '../domain/bridge';
import { useEffect, useState, type CSSProperties, type Ref } from 'react';
import type { Command, Device } from '../domain/input';
import { themed } from '../domain/theme';
import { regionOf, REGIONS } from '../domain/world';
import { HintBar, keyNames, Tabs, type Hint } from './ui';
import type { AppSettings } from '../domain/settings';

export const VIEWS = ['games', 'map', 'bank', 'trade', 'dex'] as const;
export type LibraryView = (typeof VIEWS)[number];

interface LibraryProps {
  selection: Selection;
  reducedMotion: boolean;
  view: LibraryView;
  device: Device;
  settings: AppSettings;
  onViewChange: (view: LibraryView) => void;
  onSelectGroup: (groupId: string) => void;
  /** Escolhe o jogo e volta para a aba Jogos. */
  onOpenGame: (groupId: string, gameId: string) => void;
  onSelectVersion: (gameId: string) => void;
  playRef: Ref<PlayHandle>;
  importRef: Ref<ImportHandle>;
  onCommand: (command: Command) => void;
  /** Título do jogo aberto, ou null. */
  onPlaying: (title: string | null) => void;
  panelRef: Ref<PanelHandle>;
  resumable: string[];
  /** null enquanto os saves são lidos. */
  cards: Record<string, Card> | null;
  onSettings: (settings: AppSettings) => void;
  onSavesChanged: () => void;
  trade: TradeView | null;
  askTrade: AskTrade;
}

/** O que cada legenda faz quando se clica nela (as de setas são só informação). */
const HINT_COMMANDS: Partial<Record<TextKey, Command>> = {
  hintOptions: 'options', hintPickUp: 'restart', hintMark: 'select', hintSend: 'send', hintSearch: 'search', dexSheet: 'confirm', hintFlavor: 'nextGame', hintBox: 'boxNext', hintGame: 'nextGame', hintFilters: 'restart', hintDexGame: 'boxNext',
  hintBank: 'view', hintRegion: 'confirm', hintGoGame: 'confirm', hintWorld: 'back', hintBack: 'back', cancel: 'back', hintSettings: 'menu', hintPlay: 'confirm', hintFullscreen: 'fullscreen',
};

/** Legenda dos comandos com os botões do aparelho em uso. */
function hintKeys(device: Device, view: LibraryView, versions: boolean, inRegion: boolean): [string[], TextKey][] {
  const name = (pad: number[], ...keyboard: string[]) => keyNames(device, pad, keyboard);
  /** Analógico direito, ou as teclas. */
  const stick = (way: string, ...keyboard: string[]) => (device === 'keyboard' ? keyboard : [`R ${way}`]);
  if (view === 'map') return [
    ...(inRegion
      ? [[['←', '→', '↑', '↓'], 'hintPlaces'], [name([6, 7], 'A', 'D'), 'hintMapGames'], [name([0], 'Enter'), 'hintGoGame'], [name([1], 'Esc'), 'hintWorld']] as [string[], TextKey][]
      : [[['←', '→', '↑', '↓'], 'hintTravel'], [name([0], 'Enter'), 'hintRegion']] as [string[], TextKey][]),
    [name([9], 'F1'), 'hintSettings'],
  ];
  if (view !== 'games') return [
    [['←', '→', '↑', '↓'], 'hintNavigate'],
    ...(view === 'bank'
      ? [
        [stick('↕', 'W', 'S'), 'hintGame'], [stick('↔', 'A', 'D'), 'hintBox'],
        [name([3], 'Z'), 'hintPickUp'], [name([2], 'X'), 'hintMark'], [name([0], 'C'), 'hintOptions'], ...(device === 'keyboard' ? [[['V'], 'hintSend']] : []), [name([11], 'F'), 'hintSearch'],
      ] as [string[], TextKey][]
      : [[name([0], 'Enter'), 'dexSheet'], [name([3], 'R'), 'hintFilters'], [name([6, 7], 'A', 'D'), 'hintDexGame'], [name([8], 'G'), 'hintFlavor']] as [string[], TextKey][]),
    ...(view === 'bank' ? [[name([1], 'Esc'), 'cancel']] as [string[], TextKey][] : []), [name([9], 'F1'), 'hintSettings'],
  ];
  return [
    [['←', '→'], 'hintRelease'], ...(versions ? [[['↑', '↓'], 'hintVersion']] as [string[], TextKey][] : []), [name([0], 'Enter'), 'hintPlay'], [name([4, 5], 'Q', 'E'), 'hintBank'],
    ...(device === 'keyboard' ? [[['F11'], 'hintFullscreen']] as [string[], TextKey][] : [[name([1]), 'hintBack']] as [string[], TextKey][]),
    [name([9], 'F1'), 'hintSettings'],
  ];
}

export function LibraryScreen({
  selection, reducedMotion, view, device, settings, onViewChange, onSelectGroup, onSelectVersion, onOpenGame, playRef, importRef,
  panelRef, cards, resumable, onSettings, onSavesChanged, onPlaying, onCommand, trade, askTrade,
}: LibraryProps) {
  const groups = orderedGroups();
  const groupIndex = Math.max(0, groups.findIndex(entry => entry.id === selection.groupId));
  const group = groups[groupIndex] ?? groups[0];
  const game = selectedGame(group, selection);
  const gameIndex = group.games.indexOf(game);
  const art = gameArt(game.id);
  const { language, t } = useI18n();
  const tabs = VIEWS.map(id => ({ id, label: id === 'games' ? t('games') : id === 'map' ? t('map') : id === 'bank' ? 'Bank' : id === 'trade' ? t('trades') : 'Pokédex' }));
  // O mapa abre na região do jogo escolhido.
  const [place, setPlace] = useState({ region: regionOf(group.region), zoomed: false });
  // Sair do mapa e voltar deixa a pessoa onde estava; escolher um jogo de outra região leva a ela.
  useEffect(() => { setPlace({ region: regionOf(group.region), zoomed: false }); }, [group.region]);
  /** Legenda do editor de Pokémon, no Bank, ou da ficha aberta, na Pokédex. */
  const [panelHints, setPanelHints] = useState<Hint[] | null>(null);
  useEffect(() => setPanelHints(null), [view]);
  const editing = view === 'bank' && panelHints !== null;
  const theme = view === 'games' ? game.id : view === 'map' ? REGIONS[place.region].theme : undefined;

  return (
    <main className={`library ${reducedMotion ? 'no-motion' : ''}`} data-testid="library" data-view={view} {...themed(theme)}>
      {view === 'map'
        ? <MapPanel ref={panelRef} settings={settings} cards={cards} selection={selection} place={place} onPlace={setPlace} onOpenGame={onOpenGame} />
        : <><Scenery group={group} game={game} index={gameIndex} /><div className="library-overlay" /></>}

      <nav className="view-tabs" aria-label={t('hintView')}>
        <Tabs tabs={tabs} active={view} keys={editing ? null : keyNames(device, [4, 5], ['Q', 'E'])} onTab={id => (editing ? onCommand('back') : onViewChange(id))} onStep={step => onCommand(step > 0 ? 'view' : 'viewBack')} />
      </nav>

      {view === 'map' ? <div className="map-space" /> : view === 'bank' ? (
        <BankPanel ref={panelRef} device={device} onHints={setPanelHints} settings={settings} cards={cards} gameId={game.id} onSavesChanged={onSavesChanged} />
      ) : view === 'trade' ? (
        <TradePanel ref={panelRef} settings={settings} device={device} view={trade} ask={askTrade} onHints={setPanelHints} />
      ) : view === 'dex' ? (
        <DexPanel ref={panelRef} settings={settings} device={device} cards={cards} onHints={setPanelHints} />
      ) : (
        <section className="library-body">
          <div>
            <GameDetails group={group} game={game} />
            {group.games.length > 1 && (
              <ol className="version-list" aria-label={t('versions')}>
                {group.games.map((entry, index) => (
                  <li key={entry.id}>
                    <button type="button" tabIndex={-1} className={`card ${index === gameIndex ? 'is-active' : ''}`} aria-current={index === gameIndex} onClick={() => onSelectVersion(entry.id)}>
                      <span className="version-dot" style={{ background: entry.accent }} />
                      {entry.version}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="mascot-stage">
            <MascotMark key={game.id} game={game} art={art} />
          </div>

          <div>
            {art.logo
              ? <img key={game.id} className="stage-logo" src={art.logo} alt={game.title} />
              : <h2 className="stage-title" key={game.id}>{game.title}</h2>}
            <PlayAction ref={playRef} game={game} logo={art.logo} mascot={art.mascot} device={device} settings={settings} resumable={resumable.includes(game.id)} onSettings={onSettings} onPlaying={onPlaying} />
            {cards?.[game.id]
              ? <TrainerCard card={cards[game.id]} />
              : cards && window.launcher && <ImportSave ref={importRef} key={`import-${game.id}`} gameId={game.id} device={device} settings={settings} onSavesChanged={onSavesChanged} />}
          </div>
        </section>
      )}

      {view === 'games' && (
        <div className="release-strip" role="list" aria-label={t('releases')}>
          <div className="release-track" style={{ '--at': groupIndex } as CSSProperties}>
            {groups.map((entry, index) => (
              <button
                key={entry.id}
                type="button"
                role="listitem"
                tabIndex={-1}
                className={index === groupIndex ? 'is-active' : ''}
                aria-current={index === groupIndex}
                onClick={() => onSelectGroup(entry.id)}
                title={`${groupTexts(language, entry).region} — ${entry.label} (${entry.year})`}
              >
                <img src={gameArt(selectedGame(entry, selection).id).mascot} alt="" />
                <strong>{entry.year}</strong>
              </button>
            ))}
          </div>
        </div>
      )}
      <HintBar
        device={device}
        hints={panelHints ?? hintKeys(device, view, group.games.length > 1, place.zoomed).map(([keys, label]) => {
          const command = HINT_COMMANDS[label];
          return { keys, label: t(label), onClick: command && (() => onCommand(command)) };
        })}
      />
    </main>
  );
}
