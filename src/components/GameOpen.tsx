import { useI18n } from '../domain/i18n';

/** Cobre o launcher enquanto um jogo está aberto, para nenhum clique ou botão valer nos dois ao mesmo tempo. */
export function GameOpen({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <div className="game-open" role="status">
      <strong>{t('gameOpen', { game: title })}</strong>
      <span>{t('gameOpenHint')}</span>
    </div>
  );
}
