import type { TrainerCard as Card } from '../domain/bridge';
import { useState } from 'react';
import { useI18n } from '../domain/i18n';
import { saveMessage } from '../domain/saveMessages';
import type { AppSettings } from '../domain/settings';
import { PokemonIcon } from './PokemonIcon';

/** Situação do save do jogo escolhido. */
export function TrainerCard({ card }: { card: Card }) {
  const { language, t } = useI18n();
  return (
    <section className={`trainer-card ${card.champion ? 'is-champion' : ''}`} data-testid="trainer-card" aria-label={t('trainerCard')}>
      <header><strong>{card.trainer}</strong><span>ID {card.trainerId}</span></header>
      <dl>
        <div><dt>{t('playTime')}</dt><dd>{card.playTime}</dd></div>
        {card.badges !== null && <div><dt>{t('badges')}</dt><dd>{card.badges}</dd></div>}
        <div><dt>Pokédex</dt><dd>{card.caught}</dd></div>
        <div><dt>{t('money')}</dt><dd>₽{card.money.toLocaleString(language)}</dd></div>
      </dl>
      <div className="trainer-party">{card.party.map(pokemon => <PokemonIcon key={pokemon.index} pokemon={pokemon} />)}</div>
      {card.champion && (
        <div className="champion" data-testid="champion">
          <strong>🏆 {t(card.champion.story ? 'storyDone' : 'champion')}{card.champion.wins !== null && card.champion.wins > 1 && ` ×${card.champion.wins}`}</strong>
          {card.champion.team.length > 0 && <div className="trainer-party">{card.champion.team.map(pokemon => <PokemonIcon key={pokemon.index} pokemon={pokemon} />)}</div>}
        </div>
      )}
    </section>
  );
}

/** No lugar do card, para jogos ainda sem progresso: oferece trazer um save. */
export function ImportSave({ gameId, settings, onSavesChanged }: { gameId: string; settings: AppSettings; onSavesChanged: () => void }) {
  const { language, t } = useI18n();
  const [message, setMessage] = useState('');
  const pick = async () => {
    const result = await window.launcher?.importSave({ paths: settings.paths, language, gameId });
    if (!result) return;
    setMessage(saveMessage(result, t));
    if (result.ok) onSavesChanged();
  };
  return (
    <div className="import-save">
      <button type="button" onClick={() => void pick()}>{t('importSave')}</button>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
