
 import { kindLabels, orderedGroups, selectedGame, type Selection } from '../domain/catalog';
import { gameArt } from '../domain/art';
import { Scenery, MascotMark } from './Scenery';
import { GameDetails } from './GameDetails';
import { platformForGame } from '../domain/runner-catalog';
import type { AppSettings } from '../domain/settings';

export type LibraryView = 'games' | 'bank';

interface LibraryProps {
  selection: Selection;
  reducedMotion: boolean;
  view: LibraryView;
  settings: AppSettings;
  onViewChange: (view: LibraryView) => void;
  onSelectGroup: (groupId: string) => void;
  onSelectVersion: (gameId: string) => void;
}

export function LibraryScreen({
  selection, reducedMotion, view, settings, onViewChange, onSelectGroup, onSelectVersion,
}: LibraryProps) {
  const groups = orderedGroups();
  const groupIndex = Math.max(0, groups.findIndex(entry => entry.id === selection.groupId));
  const group = groups[groupIndex] ?? groups[0];
  const game = selectedGame(group, selection);
  const gameIndex = group.games.indexOf(game);
  const art = gameArt(game.id);

  
  // Handler de execução: dispara o emulador configurado via preload (IPC)
  const launchGame = () => {
    const platform = platformForGame(group.platform, game.id);
    const romPath = settings.paths.roms?.[game.id] ?? '';
    const emulator = settings.paths.emulators?.[platform] ?? '';
    void window.launcher?.launchGame?.({
      gameId: game.id,
      platform,
      emulatorName: platform,
      executable: emulator,
      romPath,
      args: [],
      savesDir: settings.paths.savesDir,
      biosDir: settings.paths.biosDir,
    });
  };

return (
    <main className={`library ${reducedMotion ? 'no-motion' : ''}`} data-testid="library">
      <Scenery group={group} game={game} index={gameIndex} />
      <div className="library-overlay" />

      <nav className="view-tabs" aria-label="Modo da biblioteca">
        <button
          type="button"
          className={view === 'games' ? 'is-active' : ''}
          aria-current={view === 'games'}
          onClick={() => onViewChange('games')}
        >
          Jogos
        </button>
        <button
          type="button"
          className={view === 'bank' ? 'is-active' : ''}
          aria-current={view === 'bank'}
          onClick={() => onViewChange('bank')}
        >
          Bank
        </button>
      </nav>

      {view === 'bank' ? (
        <section className="bank-panel" data-testid="bank">
          <h2>Pokémon Bank</h2>
          <p>
            Organize, armazene e transfira seus Pokémon entre jogos.
            Esta área chega em uma próxima etapa — junto da execução de ROMs.
          </p>
        </section>
      ) : (
        <section className="library-body">
          <GameDetails group={group} game={game} />

          <ol className="version-list" aria-label={`Versões de ${group.label}`}>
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
            <MascotMark game={game} art={art} />
          </div>

          <div className="title-stage">
            <p className="stage-kind">{kindLabels[group.kind] ?? group.kind}</p>
            {art.logo
              ? <img key={game.id} className="stage-logo" src={art.logo} alt={game.title} />
              : <h2 className="stage-title" key={game.id}>{game.title}</h2>}
          </div>

          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={launchGame}
              disabled={!window.launcher?.launchGame}
            >
              Jogar
            </button>
            <span className="action-hint">
              Selecione uma ROM e o emulador no menu Configuraes.
            </span>
          </div>
        </section>
      )}

      <footer className="library-footer">
        {view === 'games' && (
          <div className="release-strip" role="list" aria-label="Lançamentos">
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
                    title={`${entry.region} — ${entry.label} (${entry.year})`}
                  >
                    <strong>{entry.year}</strong>
                  </button>
                ))}
              </div>
            </div>
            <span className="arrow" aria-hidden="true">›</span>
          </div>
        )}
        <p className="hints">
          <span><kbd>←</kbd><kbd>→</kbd> lançamento</span>
          <span><kbd>↑</kbd><kbd>↓</kbd> versão</span>
          <span><kbd>B</kbd><kbd>LB</kbd><kbd>RB</kbd> jogos/bank</span>
          <span><kbd>F1</kbd> configurações</span>
          <span><kbd>F11</kbd> tela cheia</span>
        </p>
      </footer>
    </main>
  );
}