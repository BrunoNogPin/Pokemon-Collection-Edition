import { createPortal } from 'react-dom';
import type { Game } from '../domain/catalog';
import { useI18n, type TextKey } from '../domain/i18n';

const N3DS = /^(x|y|omega-ruby|alpha-sapphire|ultra-sun|ultra-moon)$/;
const DS = /^(diamond|pearl|platinum|heartgold|soulsilver|black2?|white2?)$/;

/** Tela de carregamento exibida enquanto o motor abre. */
export function LoadingScreen({ game, logo, mascot, resuming, message }: { game: Game; logo?: string; mascot?: string; resuming?: boolean; message: TextKey }) {
  const { t } = useI18n();
  const tip = N3DS.test(game.id) ? 'tip3ds' : !resuming ? null : DS.test(game.id) ? 'resetDs' : 'resetGb';
  return createPortal(
    <div className="loading-screen" data-testid="loading" style={{ '--game': game.accent } as React.CSSProperties}>
      {mascot && <img className="loading-mascot" src={mascot} alt="" />}
      {logo ? <img className="loading-logo" src={logo} alt={game.title} /> : <h2>{game.title}</h2>}
      <div className="loading-bar" />
      <p role="status">{t(resuming ? 'resuming' : message)}</p>
      {tip && <p className="loading-tip">{t(tip)}</p>}
    </div>,
    document.body,
  );
}
