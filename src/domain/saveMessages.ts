import type { MoveWarning, SaveResult } from './bridge';
import { catalog } from './catalog';
import { isTextKey, type TextKey } from './i18n';

type Translate = (key: TextKey, values?: Record<string, string>) => string;

/** Explica o resultado de importar um save ou mover um Pokémon. */
export function saveMessage(result: SaveResult | undefined, t: Translate): string {
  if (result?.ok) return t(result.replaced ? 'saveReplaced' : 'saveImported');
  const key = `save_${result?.error}`;
  const titles = catalog.flatMap(group => group.games).filter(game => result?.games?.includes(game.id)).map(game => game.title);
  const message = t(isTextKey(key) ? key : 'save_UNEXPECTED', { game: titles.join(' / ') || t('otherGame') });
  return result?.detail && isTextKey(key) && key !== 'save_UNEXPECTED' ? `${result.detail}: ${message}` : message;
}

/** O que muda no Pokémon ao entrar no outro jogo. */
export function moveWarning({ code, detail }: MoveWarning, t: Translate): string {
  const key = `move_${code}`;
  return isTextKey(key) ? t(key, { detail: detail ?? '' }) : detail ?? code;
}
