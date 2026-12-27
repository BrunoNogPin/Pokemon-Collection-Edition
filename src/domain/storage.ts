import { catalog, initialSelection, type Selection } from './catalog';
import { defaultSettings, parseSettings, type AppSettings } from './settings';

export const STORAGE_KEY = 'pokemon-collection.visual.v1';
export const SETTINGS_KEY = 'pokemon-collection.settings.v1';
/** Lugares já visitados no mapa-múndi: "região-número do Pokémon". */
export const PLACES_KEY = 'pokemon-collection.places.v1';
/** Treinador que apareceu por último na abertura. */
const STARTER_KEY = 'pokemon-collection.starter.v1';
export interface Preferences { reducedMotion: boolean; skipIntro: boolean }
export interface SavedState { schemaVersion: 1; selection: Selection; preferences: Preferences }
export const defaults: SavedState = {
  schemaVersion: 1,
  selection: initialSelection,
  preferences: { reducedMotion: false, skipIntro: false },
};
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function decodeSavedState(raw: string | null): SavedState {
  try {
    const saved = record(JSON.parse(raw ?? 'null'));
    if (saved.schemaVersion !== 1) return structuredClone(defaults);
    const selection = record(saved.selection);
    const versions = record(selection.versions);
    const preferences = record(saved.preferences);
    const validVersions: Record<string, string> = {};
    for (const group of catalog) {
      if (group.games.some(game => game.id === versions[group.id])) validVersions[group.id] = versions[group.id] as string;
    }
    return {
      schemaVersion: 1,
      selection: { groupId: catalog.some(group => group.id === selection.groupId) ? selection.groupId as string : initialSelection.groupId, versions: validVersions },
      preferences: { reducedMotion: preferences.reducedMotion === true, skipIntro: preferences.skipIntro === true },
    };
  } catch { return structuredClone(defaults); }
}
export function loadSavedState(): SavedState {
  try { return decodeSavedState(localStorage.getItem(STORAGE_KEY)); }
  catch { return structuredClone(defaults); }
}
export function saveState(state: SavedState): boolean {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}
export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings();
    return parseSettings(JSON.parse(raw));
  } catch { return defaultSettings(); }
}
export function saveSettings(settings: AppSettings): boolean {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; }
  catch { return false; }
}
/** Treinador que apareceu por último na abertura: a próxima começa com outro. */
export function loadStarter(): string | undefined {
  try { return localStorage.getItem(STARTER_KEY) ?? undefined; }
  catch { return undefined; }
}
export function saveStarter(id: string) {
  try { localStorage.setItem(STARTER_KEY, id); } catch { /* sem lugar para guardar, a próxima só pode repetir */ }
}
export function loadPlaces(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PLACES_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(place => typeof place === 'string') : [];
  } catch { return []; }
}
export function savePlaces(places: string[]): boolean {
  try { localStorage.setItem(PLACES_KEY, JSON.stringify(places)); return true; }
  catch { return false; }
}
