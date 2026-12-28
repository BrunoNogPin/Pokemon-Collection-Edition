import type { PokemonInfo } from './bridge';

/** Procura nas caixas: cada condição preenchida precisa valer. Os nomes são os que o jogo mostra. */
export interface SearchTerms { species?: number; typeA?: number; typeB?: number; move?: number; ability?: string; nature?: string; item?: string; ball?: string; gender?: number; shiny?: number }
export type SearchField = keyof SearchTerms;
export const SEARCH_FIELDS: SearchField[] = ['species', 'typeA', 'typeB', 'move', 'ability', 'nature', 'item', 'ball', 'gender', 'shiny'];

const TESTS: { [Field in SearchField]: (mon: PokemonInfo, wanted: NonNullable<SearchTerms[Field]>) => boolean } = {
  species: (mon, wanted) => mon.species === wanted,
  typeA: (mon, wanted) => mon.types?.includes(wanted) === true,
  typeB: (mon, wanted) => mon.types?.includes(wanted) === true,
  move: (mon, wanted) => mon.moves?.some(move => move.id === wanted) === true,
  ability: (mon, wanted) => mon.ability === wanted,
  nature: (mon, wanted) => mon.nature === wanted,
  item: (mon, wanted) => (wanted === '' ? !mon.item : mon.item === wanted),
  ball: (mon, wanted) => mon.sheet?.ball === wanted,
  gender: (mon, wanted) => (mon.gender ?? 2) === wanted,
  shiny: (mon, wanted) => mon.shiny === (wanted === 1),
};

export const searching = (terms: SearchTerms) => SEARCH_FIELDS.some(field => terms[field] !== undefined);
export function found(mon: PokemonInfo, terms: SearchTerms): boolean {
  if (mon.egg) return false;
  return SEARCH_FIELDS.every(field => terms[field] === undefined || (TESTS[field] as (mon: PokemonInfo, wanted: unknown) => boolean)(mon, terms[field]));
}

export interface SearchOption { value: string | number; label: string; species?: number; type?: number; item?: string }
/** O que dá para procurar: só o que existe nas caixas à mostra, em ordem alfabética. */
export function searchOptions(mons: readonly PokemonInfo[], field: SearchField): SearchOption[] {
  const seen = new Map<string | number, SearchOption>();
  const add = (option: SearchOption) => { if (!seen.has(option.value)) seen.set(option.value, option); };
  for (const mon of mons) {
    if (mon.egg) continue;
    if (field === 'species') add({ value: mon.species, label: mon.name, species: mon.species });
    if (field === 'move') for (const move of mon.moves ?? []) add({ value: move.id, label: move.name, type: move.type });
    if (field === 'ability' && mon.ability) add({ value: mon.ability, label: mon.ability });
    if (field === 'nature' && mon.nature) add({ value: mon.nature, label: mon.nature });
    if (field === 'item' && mon.item) add({ value: mon.item, label: mon.item, item: mon.item });
    if (field === 'ball' && mon.sheet?.ball) add({ value: mon.sheet.ball, label: mon.sheet.ball, item: mon.sheet.ball });
  }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}
