import regional from './regionalDex.json';
import type { DexForm } from './bridge';
import type { TextKey } from './i18n';
import { drawnForms } from './icons';

export type DexState = 'caught' | 'seen' | 'none';
export interface DexSpecies { species: number; name: string; state: DexState; types?: number[]; stats?: number[]; height?: number; weight?: number; forms?: DexForm[]; /** Nesta Pokédex existem as formas Gigantamax (Sword, Shield e a do launcher). */ giants?: boolean }
/** Uma lista da Pokédex (Kanto, Costa de Kalos, Nacional...); first é o número do primeiro. */
export interface DexArea { id: string; label: TextKey; species: number[]; first: number }

export const STATUSES = ['all', 'caught', 'seen', 'missing', 'unseen'] as const;
export const ORDERS = ['number', 'name', 'heavy', 'light', 'tall', 'short'] as const;
export interface DexFilters { status: (typeof STATUSES)[number]; type: number | null; letter: string | null; order: (typeof ORDERS)[number] }
export const NO_FILTERS: DexFilters = { status: 'all', type: null, letter: null, order: 'number' };

type RegionalId = keyof typeof regional;
const REGIONAL: [string[], RegionalId[]][] = [
  [['red', 'green', 'blue', 'yellow', 'firered', 'leafgreen'], ['kanto']],
  [['gold', 'silver', 'crystal'], ['johto']], [['ruby', 'sapphire', 'emerald'], ['hoenn']],
  [['diamond', 'pearl'], ['sinnoh']], [['platinum'], ['sinnohPlatinum']], [['heartgold', 'soulsilver'], ['johtoRemake']],
  [['black', 'white'], ['unova']], [['black2', 'white2'], ['unova2']],
  [['x', 'y'], ['kalosCentral', 'kalosCoastal', 'kalosMountain']], [['omega-ruby', 'alpha-sapphire'], ['hoennRemake']],
  [['sun', 'moon'], ['alola']], [['ultra-sun', 'ultra-moon'], ['alolaUltra']],
  [['lets-go-pikachu', 'lets-go-eevee'], ['kantoLetsGo']], [['sword', 'shield'], ['galar', 'galarArmor', 'galarCrown']],
  [['brilliant-diamond', 'shining-pearl'], ['sinnohRemake']], [['legends-arceus'], ['hisui']],
  [['scarlet', 'violet'], ['paldea', 'kitakami', 'blueberry']], [['legends-za'], ['lumiose', 'hyperspace']],
];
const LABELS: Record<RegionalId, TextKey> = {
  kanto: 'areaKanto', johto: 'areaJohto', johtoRemake: 'areaJohto', hoenn: 'areaHoenn', hoennRemake: 'areaHoenn', sinnoh: 'areaSinnoh', sinnohPlatinum: 'areaSinnoh',
  unova: 'areaUnova', unova2: 'areaUnova', kalosCentral: 'areaKalosCentral', kalosCoastal: 'areaKalosCoastal', kalosMountain: 'areaKalosMountain', alola: 'areaAlola', alolaUltra: 'areaAlola',
  kantoLetsGo: 'areaKanto', galar: 'dexGalar', galarArmor: 'dexArmor', galarCrown: 'dexCrown', sinnohRemake: 'areaSinnoh', hisui: 'dexHisui',
  paldea: 'areaPaldea', kitakami: 'dexKitakami', blueberry: 'dexBlueberry', lumiose: 'dexLumiose', hyperspace: 'dexHyperspace',
};
const NATIONAL_LAST = [0, 151, 251, 386, 493, 649, 721, 807];
/** Nos jogos de Switch só os remakes de Sinnoh têm a Nacional. */
const NO_NATIONAL = /^(lets-go-.*|sword|shield|legends-.*|scarlet|violet)$/;
/** Primeiro número nacional de cada região. */
const REGIONS: [TextKey, number][] = [
  ['areaKanto', 1], ['areaJohto', 152], ['areaHoenn', 252], ['areaSinnoh', 387], ['areaUnova', 494], ['areaKalos', 650], ['areaAlola', 722], ['areaGalar', 810], ['areaPaldea', 906],
];
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);

/** Listas de um jogo, a regional primeiro, como ele mostra. */
export function gameAreas(gameId: string, generation: number): DexArea[] {
  const regionalAreas = (REGIONAL.find(([games]) => games.includes(gameId))?.[1] ?? []).map(id => ({ id, label: LABELS[id], ...regional[id] }));
  // Em Kanto e na Johto original a lista regional já é tudo o que existe no jogo.
  if (generation <= 2 || NO_NATIONAL.test(gameId)) return regionalAreas;
  const last = regionalAreas[0]?.id === 'sinnohRemake' ? NATIONAL_LAST[4] : NATIONAL_LAST[generation];
  return [...regionalAreas, { id: 'national', label: 'areaNational', species: range(1, last), first: 1 }];
}

/** Listas da Pokédex do launcher: tudo, ou uma região por vez. */
export function launcherAreas(last: number): DexArea[] {
  return [
    { id: 'national', label: 'areaAll', species: range(1, last), first: 1 },
    ...REGIONS.map(([label, first], index) => ({ id: label, label, first, species: range(first, Math.min(last, (REGIONS[index + 1]?.[1] ?? Infinity) - 1)) })).filter(area => area.species.length > 0),
  ];
}

/** Forma à mostra na ficha; id é o do desenho. */
export interface ShownForm { id: string; name: string; data?: DexForm }
/** Eternamax não é Gigantamax, mas aparece junto. */
const ETERNATUS = 890;
/** Altura mínima das formas Gigantamax e da Eternamax, em metros, como nos jogos; o peso eles não dizem. Urshifu tem duas: a de um golpe e a de vários. */
const GIANT_METERS: Record<number, number | readonly number[]> = {
  3: 24, 6: 28, 9: 25, 12: 17, 25: 21, 52: 33, 68: 25, 94: 20, 99: 19, 131: 24, 133: 18, 143: 35, 569: 21, 809: 25, 812: 28, 815: 27, 818: 40, 823: 14, 826: 14, 834: 24, 839: 42, 841: 24, 842: 24,
  844: 22, 849: 24, 851: 75, 858: 26, 861: 32, 869: 30, 879: 23, 884: 43, 890: 100, 892: [29, 26],
};
export const giantMeters = (species: number, id: string): number | undefined => (id.startsWith('gmax') ? [GIANT_METERS[species]].flat()[Number(id.slice(4))] : undefined);
/** As formas com desenho próprio, a comum primeiro e as gigantes logo depois, para não sumirem no fim de uma fila comprida. O nome vazio é o da comum; "Gmax" e "Emax" a tela traduz. */
export function shownForms({ species, forms, giants }: DexSpecies): ShownForm[] {
  const drawn = drawnForms(species);
  const giant = drawn.filter(id => giants && id.startsWith('gmax'));
  const known = new Map((forms ?? []).map(form => [String(form.form), form]));
  const base = known.get('0');
  return [
    { id: '0', name: base?.name ?? '', data: base },
    // Com mais de uma (Urshifu), o nome leva o da forma de onde vem.
    ...giant.map((id, index) => ({ id, name: species === ETERNATUS ? 'Emax' : giant.length > 1 ? `Gmax-${known.get(String(index))?.name ?? index + 1}` : 'Gmax', data: known.get(species === ETERNATUS ? '1' : String(index)) ?? base })),
    ...drawn.filter(id => id === 'f' || known.has(id)).map(id => ({ id, name: id === 'f' ? 'F' : known.get(id)!.name.replace(/^\*/, ''), data: known.get(id === 'f' ? '1' : id) })),
  ];
}

/** Texto de como o Pokémon aparece no lugar; as três varas de pesca usam o mesmo. */
export const placeKey = (method: string) => `place_${method.replace(/^(Old|Good|Super)_Rod$/, 'Rod')}`;

/** Compara sem acento: "Éevee" fica na letra E. */
export const initial = (name: string) => name.normalize('NFD').charAt(0).toUpperCase();

export function filterDex<T extends DexSpecies>(list: T[], { status, type, letter, order }: DexFilters): T[] {
  const matches = (item: T) => (status === 'all' || (status === 'missing' ? item.state !== 'caught' : status === 'unseen' ? item.state === 'none' : item.state === status))
    && (type === null || item.types?.includes(type) === true)
    && (letter === null || initial(item.name) === letter);
  const shown = list.filter(matches);
  if (order === 'number') return shown;
  if (order === 'name') return shown.sort((a, b) => a.name.localeCompare(b.name));
  const [field, sign] = ({ heavy: ['weight', -1], light: ['weight', 1], tall: ['height', -1], short: ['height', 1] } as const)[order];
  return shown.sort((a, b) => ((a[field] ?? 0) - (b[field] ?? 0)) * sign);
}
