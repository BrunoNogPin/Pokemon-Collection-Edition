import type { ReleaseGroup, Game } from '../domain/catalog';
import { groupTexts, useI18n } from '../domain/i18n';

export function GameDetails({ group, game }: { group: ReleaseGroup; game: Game }) {
  const { language, t } = useI18n();
  const texts = groupTexts(language, group);
  return (
    <aside className="details" data-testid="details">
      <p className="eyebrow">{texts.kind} · {t('generation')} {group.generation}</p>
      <h2>{game.title}</h2>
      <dl>
        <div><dt>{t('region')}</dt><dd>{texts.region}</dd></div>
        <div><dt>{t('platform')}</dt><dd>{group.platform}</dd></div>
        <div><dt>{t('release')}</dt><dd>{group.year}</dd></div>
        <div><dt>{t('developer')}</dt><dd>{group.developer}</dd></div>
      </dl>
      <p className="synopsis">{texts.synopsis}</p>
      <div className="credits">
        <p className="credits-label">{t('credits')}</p>
        <p>{texts.credits}</p>
      </div>
    </aside>
  );
}
