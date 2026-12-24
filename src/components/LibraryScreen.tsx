
 import { groupTexts, useI18n, type TextKey } from '../domain/i18n';
import { orderedGroups, selectedGame, type Selection } from '../domain/catalog';
import { gameArt } from '../domain/art';
import { Scenery, MascotMark } from './Scenery';
import { GameDetails } from './GameDetails';
import { PlayAction, type PlayHandle } from './PlayAction';
import { BankPanel, type PanelHandle } from './BankPanel';
import { DexPanel } from './DexPanel';
import { ImportSave, TrainerCard } from './TrainerCard';
import type { TrainerCard as Card } from '../domain/bridge';
import type { CSSProperties, Ref } from 'react';
import { buttonName, type Command, type Device } from '../domain/input';
import type { AppSettings } from '../domain/settings';

export const VIEWS = ['games', 'bank', 'dex'] as const;
export type LibraryView = (typeof VIEWS)[number];

interface LibraryProps {
  selection: Selection;
  reducedMotion: boolean;
  view: LibraryView;
  device: Device;
  settings: AppSettings;
  onViewChange: (view: LibraryView) => void;
  onSelectGroup: (groupId: string) => void;
  onSelectVersion: (gameId: string) => void;
  playRef: Ref<PlayHandle>;
  onCommand: (command: Command) => void;
  /** Título do jogo aberto, ou null. */
  onPlaying: (title: string | null) => void;
  panelRef: Ref<PanelHandle>;
  resumable: string[];
  /** null enquanto os saves são lidos. */
  cards: Record<string, Card> | null;
  onSettings: (settings: AppSettings) => void;
  onSavesChanged: () => void;
}

/** O que cada legenda faz quando se clica nela (as de setas são só informação). */
const HINT_COMMANDS: Partial<Record<TextKey, Command>> = {
  hintOptions: 'confirm', hintPickUp: 'restart', hintMark: 'select', hintBox: 'boxNext', hintFilters: 'confirm', hintDexGame: 'boxNext',
  hintView: 'view', hintBank: 'view', hintBack: 'back', hintSettings: 'menu', hintPlay: 'confirm', hintCredits: 'credits', hintFullscreen: 'fullscreen',
};

/** Legenda dos comandos com os botões do aparelho em uso; também funciona com o mouse. */
function Hints({ device, view, onCommand }: { device: Device; view: LibraryView; onCommand: (command: Command) => void }) {
  const { t } = useI18n();
  const pad = device !== 'keyboard';
  const button = (index: number, key: string) => (pad ? buttonName(device, index) : key);
  const hints: [string[], TextKey][] = view !== 'games'
    ? [
      [['←', '→', '↑', '↓'], 'hintMove'],
      ...(view === 'bank'
        ? [[[button(0, 'Enter')], 'hintOptions'], [[button(3, 'R')], 'hintPickUp'], [[button(2, 'S')], 'hintMark'], [[button(6, 'Q'), button(7, 'E')], 'hintBox']] as [string[], TextKey][]
        : [[[button(0, 'Enter')], 'hintFilters'], [[button(6, 'Q'), button(7, 'E')], 'hintDexGame']] as [string[], TextKey][]),
      [pad ? [buttonName(device, 4), buttonName(device, 5)] : ['B'], 'hintView'], [[pad ? buttonName(device, 1) : 'Esc'], 'hintBack'],
      [[pad ? buttonName(device, 9) : 'F1'], 'hintSettings'],
    ]
    : device === 'keyboard'
    ? [
      [['←', '→'], 'hintRelease'], [['↑', '↓'], 'hintVersion'], [['B'], 'hintBank'], [['Enter'], 'hintPlay'],
      [['F1'], 'hintSettings'], [['C'], 'hintCredits'], [['F11'], 'hintFullscreen'],
    ]
    : [
      [['←', '→'], 'hintRelease'], [['↑', '↓'], 'hintVersion'],
      [[buttonName(device, 4), buttonName(device, 5)], 'hintBank'], [[buttonName(device, 0)], 'hintPlay'],
      [[buttonName(device, 1)], 'hintBack'], [[buttonName(device, 9)], 'hintSettings'],
    ];
  return (
    <p className="hints" data-testid="hints" data-device={device}>
      {hints.map(([keys, label]) => {
        const command = HINT_COMMANDS[label];
        const text = <>{keys.map(key => <kbd key={key}>{key}</kbd>)} {t(label)}</>;
        return command
          ? <button key={label} type="button" tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={() => onCommand(command)}>{text}</button>
          : <span key={label}>{text}</span>;
      })}
    </p>
  );
}

export function LibraryScreen({
  selection, reducedMotion, view, device, settings, onViewChange, onSelectGroup, onSelectVersion, playRef,
  panelRef, cards, resumable, onSettings, onSavesChanged, onPlaying, onCommand,
}: LibraryProps) {
  const groups = orderedGroups();
  const groupIndex = Math.max(0, groups.findIndex(entry => entry.id === selection.groupId));
  const group = groups[groupIndex] ?? groups[0];
  const game = selectedGame(group, selection);
  const gameIndex = group.games.indexOf(game);
  const art = gameArt(game.id);
  const { language, t } = useI18n();

return (
    <main className={`library ${reducedMotion ? 'no-motion' : ''}`} data-testid="library" style={{ '--game': game.accent } as CSSProperties}>
      <Scenery group={group} game={game} index={gameIndex} />
      <div className="library-overlay" />

      <nav className="view-tabs" aria-label="Modo da biblioteca">
        {VIEWS.map(entry => (
          <button key={entry} type="button" className={view === entry ? 'is-active' : ''} aria-current={view === entry} onClick={() => onViewChange(entry)}>
            {entry === 'games' ? t('games') : entry === 'bank' ? 'Bank' : 'Pokédex'}
          </button>
        ))}
      </nav>

      {view === 'bank' ? (
        <BankPanel ref={panelRef} settings={settings} cards={cards} gameId={game.id} onBack={() => onViewChange('games')} onSavesChanged={onSavesChanged} />
      ) : view === 'dex' ? (
        <DexPanel ref={panelRef} settings={settings} device={device} cards={cards} onBack={() => onViewChange('games')} />
      ) : (
        <section className="library-body">
          <GameDetails group={group} game={game} />

          <ol className="version-list" aria-label={t('versions')}>
            {group.games.map((entry, index) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className={index === gameIndex ? 'is-active' : ''}
                  aria-current={index === gameIndex}
                  onClick={() => onSelectVersion(entry.id)}
                >
                  <span className="version-dot" style={{ background: entry.accent }} />
                  {entry.version}
                </button>
              </li>
            ))}
          </ol>

          <div className="mascot-stage">
            <MascotMark key={game.id} game={game} art={art} />
          </div>

          <div className="title-stage">
            <p className="stage-kind">{groupTexts(language, group).kind}</p>
            {art.logo
              ? <img key={game.id} className="stage-logo" src={art.logo} alt={game.title} />
              : <h2 className="stage-title" key={game.id}>{game.title}</h2>}
            <PlayAction ref={playRef} game={game} logo={art.logo} mascot={art.mascot} settings={settings} resumable={resumable.includes(game.id)} onSettings={onSettings} onPlaying={onPlaying} />
            {cards?.[game.id]
              ? <TrainerCard card={cards[game.id]} />
              : cards && window.launcher && !group.platform.includes('Switch') && <ImportSave key={`import-${game.id}`} gameId={game.id} settings={settings} onSavesChanged={onSavesChanged} />}
          </div>
        </section>
      )}

      <footer className="library-footer">
        {view === 'games' && (
          <div className="release-strip" role="list" aria-label={t('releases')}>
            <span className="arrow" aria-hidden="true">‹</span>
            <div className="release-viewport">
              <div className="release-track" style={{ transform: `translateX(-${(groupIndex + 0.5) * 120}px)` }}>
                {groups.map((entry, index) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="listitem"
                    className={index === groupIndex ? 'is-active' : ''}
                    aria-current={index === groupIndex}
                    onClick={() => onSelectGroup(entry.id)}
                    title={`${groupTexts(language, entry).region} — ${entry.label} (${entry.year})`}
                  >
                    <img src={gameArt(selectedGame(entry, selection).id).mascot} alt="" loading="lazy" decoding="async" />
                    <strong>{entry.year}</strong>
                  </button>
                ))}
              </div>
            </div>
            <span className="arrow" aria-hidden="true">›</span>
          </div>
        )}
        <Hints device={device} view={view} onCommand={onCommand} />
      </footer>
    </main>
  );
}