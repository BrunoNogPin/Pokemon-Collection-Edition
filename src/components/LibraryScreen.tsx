
 import { groupTexts, useI18n } from '../domain/i18n';
import { orderedGroups, selectedGame, type Selection } from '../domain/catalog';
import { gameArt } from '../domain/art';
import { Scenery, MascotMark } from './Scenery';
import { GameDetails } from './GameDetails';
import { PlayAction, type PlayHandle } from './PlayAction';
import type { Ref } from 'react';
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
  playRef: Ref<PlayHandle>;
}

export function LibraryScreen({
  selection, reducedMotion, view, settings, onViewChange, onSelectGroup, onSelectVersion, playRef,
}: LibraryProps) {
  const groups = orderedGroups();
  const groupIndex = Math.max(0, groups.findIndex(entry => entry.id === selection.groupId));
  const group = groups[groupIndex] ?? groups[0];
  const game = selectedGame(group, selection);
  const gameIndex = group.games.indexOf(game);
  const art = gameArt(game.id);
  const { language, t } = useI18n();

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
          {t('games')}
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
          <p>{t('bankText')}</p>
        </section>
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
            <MascotMark game={game} art={art} />
          </div>

          <div className="title-stage">
            <p className="stage-kind">{groupTexts(language, group).kind}</p>
            {art.logo
              ? <img key={game.id} className="stage-logo" src={art.logo} alt={game.title} />
              : <h2 className="stage-title" key={game.id}>{game.title}</h2>}
            <PlayAction ref={playRef} game={game} logo={art.logo} mascot={art.mascot} settings={settings} />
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
                    <strong>{entry.year}</strong>
                  </button>
                ))}
              </div>
            </div>
            <span className="arrow" aria-hidden="true">›</span>
          </div>
        )}
        <p className="hints">
          <span><kbd>←</kbd><kbd>→</kbd> {t('hintRelease')}</span>
          <span><kbd>↑</kbd><kbd>↓</kbd> {t('hintVersion')}</span>
          <span><kbd>B</kbd><kbd>LB</kbd><kbd>RB</kbd> {t('hintBank')}</span>
          <span><kbd>Enter</kbd> {t('hintPlay')}</span>
          <span><kbd>F1</kbd> {t('hintSettings')}</span>
          <span><kbd>C</kbd> {t('hintCredits')}</span>
          <span><kbd>F11</kbd> {t('hintFullscreen')}</span>
        </p>
      </footer>
    </main>
  );
}