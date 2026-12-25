import { createPortal } from 'react-dom';
import { gameArt } from '../domain/art';
import type { Game } from '../domain/catalog';
import { useI18n, type TextKey } from '../domain/i18n';
import { themeStyle } from '../domain/theme';

const N3DS = /^(x|y|omega-ruby|alpha-sapphire|ultra-sun|ultra-moon)$/;
const DS = /^(diamond|pearl|platinum|heartgold|soulsilver|black2?|white2?)$/;

/** Tela de carregamento exibida enquanto o motor abre. */
export function LoadingScreen({ game, logo, mascot, resuming, message }: { game: Game; logo?: string; mascot?: string; resuming?: boolean; message: TextKey }) {
  const { t } = useI18n();
  const tip = N3DS.test(game.id) ? 'tip3ds' : !resuming ? null : DS.test(game.id) ? 'resetDs' : 'resetGb';
  const { background } = gameArt(game.id);
  return createPortal(
    <div className="loading-screen" data-testid="loading" style={themeStyle(game.id)}>
      {background && <img className="loading-scene" src={background} alt="" />}
      {mascot && <img className="loading-mascot" src={mascot} alt="" />}
      <section className="loading-card">
        {logo ? <img src={logo} alt={game.title} /> : <h2>{game.title}</h2>}
        <div>
          <p role="status">{t(resuming ? 'resuming' : message)}</p>
          <div className="loading-bar" />
          <small>{tip ? t(tip) : game.title}</small>
        </div>
      </section>
    </div>,
    document.body,
  );
}
