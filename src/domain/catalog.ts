import data from '../data/catalog.json';

export interface Game {
  id: string;
  title: string;
  version: string;
  mascot: string;
  accent: string;
}
export interface ReleaseGroup {
  id: string;
  region: string;
  platform: string;
  generation: number;
  kind: string;
  year: number;
  order: number;
  label: string;
  synopsis: string;
  developer: string;
  credits: string;
  sourceTitle: string;
  metadataStatus: string;
  games: Game[];
}
export const catalog: ReleaseGroup[] = data.groups;
export const gameCount = catalog.reduce((total, group) => total + group.games.length, 0);
export const kindLabels: Record<string, string> = {
  original: 'Aventura original', enhanced: 'Versão aprimorada', remake: 'Remake', sequel: 'Sequência', legends: 'Pokémon Legends',
};
/** Ordenação fixa por ano de lançamento; a ordenação por região foi removida por decisão do autor. */
export function orderedGroups(): ReleaseGroup[] {
  return [...catalog].sort((a, b) => a.year - b.year || a.order - b.order);
}
export function wrap(index: number, length: number): number {
  return ((index % length) + length) % length;
}
export interface Selection { groupId: string; versions: Record<string, string> }
export const initialSelection: Selection = { groupId: catalog[0].id, versions: {} };
export function selectedGame(group: ReleaseGroup, selection: Selection): Game {
  return group.games.find(game => game.id === selection.versions[group.id]) ?? group.games[0];
}
export function moveGroup(selection: Selection, direction: number): Selection {
  const groups = orderedGroups();
  const index = Math.max(0, groups.findIndex(group => group.id === selection.groupId));
  return { ...selection, groupId: groups[wrap(index + direction, groups.length)].id };
}
export function moveVersion(selection: Selection, direction: number): Selection {
  const group = catalog.find(entry => entry.id === selection.groupId) ?? catalog[0];
  const index = group.games.indexOf(selectedGame(group, selection));
  return { ...selection, versions: { ...selection.versions, [group.id]: group.games[wrap(index + direction, group.games.length)].id } };
}