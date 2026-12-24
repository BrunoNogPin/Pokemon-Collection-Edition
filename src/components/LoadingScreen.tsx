import { createPortal } from 'react-dom';
import type { Game } from '../domain/catalog';
import { useI18n, type TextKey } from '../domain/i18n';

/** Tela de carregamento exibida enquanto o motor abre. */
export function LoadingScreen({ game, logo, mascot, message }: { game: Game; logo?: string; mascot?: string; message: TextKey }) {
  const { t } = useI18n();
  return createPortal(
    <div className="loading-screen" data-testid="loading" style={{ '--game': game.accent } as React.CSSProperties}>
      {mascot && <img className="loading-mascot" src={mascot} alt="" />}
      {logo ? <img className="loading-logo" src={logo} alt={game.title} /> : <h2>{game.title}</h2>}
      <div className="loading-bar" />
      <p role="status">{t(message)}</p>
    </div>,
    document.body,
  );
}
