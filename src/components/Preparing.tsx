import { useImperativeHandle, useRef, type Ref } from 'react';
import type { PrepareProgress } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { useI18n } from '../domain/i18n';
import { Ask, type AskHandle } from './Ask';

/** Grupo e título de um jogo do catálogo. */
export function findGame(gameId: string) {
  const group = catalog.find(entry => entry.games.some(game => game.id === gameId));
  return { groupId: group?.id ?? '', title: group?.games.find(game => game.id === gameId)?.title ?? '' };
}

/** Faixa que acompanha o preparo fora da página do jogo. */
export function PreparingNote({ progress }: { progress: PrepareProgress }) {
  const { t } = useI18n();
  return (
    <p className="preparing-note" role="status" data-testid="preparing-note">
      <span>{t('preparingNow', { game: findGame(progress.gameId).title })} <b>{progress.percent ?? 0}%</b></span>
      <progress max={100} value={progress.percent ?? 0} />
      <small>{t('doNotClose')}</small>
    </p>
  );
}

/** O preparo terminou (bem ou mal), em qualquer tela do launcher. */
export function PreparedAsk({ ref, progress, onPlay, onSee, onClose }: { ref: Ref<AskHandle>; progress: PrepareProgress; onPlay: () => void; onSee: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const ask = useRef<AskHandle>(null);
  useImperativeHandle(ref, () => ({ command: command => ask.current?.command(command) }));
  const game = findGame(progress.gameId).title;
  return progress.error
    ? <Ask ref={ask} question={t('gameNotReady', { game })} note={t('gameNotReadyNote')} yes={t('seeGame')} no={t('later')} ready onYes={onSee} onNo={onClose} />
    : <Ask ref={ask} question={t('gameReadyTitle', { game })} note={t('gameReadyNote')} yes={t('playNow')} no={t('later')} ready onYes={onPlay} onNo={onClose} />;
}
