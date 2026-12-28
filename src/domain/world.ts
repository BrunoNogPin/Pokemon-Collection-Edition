// Mapa-múndi: onde fica cada região, em unidades do desenho (1600 x 900). Os lugares estão em places.ts, e o contorno das ilhas, em worldLand.ts.
// Só dados e contas: scripts/build-map-shades.mjs também usa este arquivo (daí o ".ts" nos imports).
import type { Habitat } from './habitat';
import { PLACES, type Place } from './places.ts';
import { LAND } from './worldLand.ts';

export type RegionId = 'kanto' | 'johto' | 'hoenn' | 'sinnoh' | 'hisui' | 'unova' | 'kalos' | 'alola' | 'galar' | 'paldea';
export type Point = readonly [x: number, y: number];
export type Direction = 'left' | 'right' | 'up' | 'down';
type Shape = readonly Point[];

interface Region {
  /** Onde fica o nome no mapa. */
  pin: Point;
  /** Para onde a câmera olha ao entrar. */
  view: Point;
  /** Jogo que empresta as cores. */
  theme: string;
  /** Contorno das ilhas em que os Pokémon passeiam. */
  land: readonly Shape[];
  /** Arquipélagos da região que ficam longe dela, no mapa. */
  far?: readonly (readonly Shape[])[];
}

/** A pintura vai além do desenho, para sobrar mar em qualquer formato de janela. */
export const ART = { x: -240, y: -135, width: 2080, height: 1170 };

/** Kanto e Johto dividem a mesma ilha: a primeira das terras de Johto. */
const HONSHU = LAND.johto[0];

export const REGIONS: Record<RegionId, Region> = {
  kanto: { pin: [1420, 512], view: [1400, 405], theme: 'red', land: [HONSHU, ...LAND.kanto], far: [LAND.sevii] },
  johto: { pin: [1160, 512], view: [1170, 405], theme: 'gold', land: LAND.johto },
  hoenn: { pin: [1100, 805], view: [1170, 735], theme: 'emerald', land: LAND.hoenn },
  sinnoh: { pin: [1300, 293], view: [1310, 158], theme: 'platinum', land: LAND.sinnoh },
  hisui: { pin: [1390, 205], view: [1310, 158], theme: 'legends-arceus', land: LAND.sinnoh },
  unova: { pin: [210, 250], view: [230, 262], theme: 'black2', land: LAND.unova },
  kalos: { pin: [820, 585], view: [808, 556], theme: 'x', land: LAND.kalos },
  alola: { pin: [205, 846], view: [225, 738], theme: 'sun', land: LAND.alola },
  galar: { pin: [714, 245], view: [735, 215], theme: 'sword', land: LAND.galar },
  paldea: { pin: [548, 846], view: [548, 775], theme: 'scarlet', land: LAND.paldea, far: [LAND.kitakami, LAND.blueberry] },
};
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
/** Região do mapa pelo nome que ela tem no catálogo. */
export const regionOf = (name: string) => name.toLowerCase() as RegionId;

/** Cada uma usa a sua metade da ilha. */
export const HALVES: Partial<Record<RegionId, string>> = {
  johto: 'M1000,250H1293V530H1000Z',
  kanto: 'M1293,250H1600V900H1293Z',
};

const at = <T,>(list: readonly T[], index: number) => list[(index + list.length) % list.length];

/** Curva fechada que passa pelos pontos. */
export function smooth(points: readonly Point[]): string {
  return points.reduce((path, point, index) => {
    const [before, next, after] = [at(points, index - 1), at(points, index + 1), at(points, index + 2)];
    return `${path}C${point[0] + (next[0] - before[0]) / 6},${point[1] + (next[1] - before[1]) / 6} ${next[0] - (after[0] - point[0]) / 6},${next[1] - (after[1] - point[1]) / 6} ${next}`;
  }, `M${points[0]}`) + 'Z';
}

/** Contorno de toda a terra da região, em caminhos de SVG. */
export const coast = (id: RegionId): string[] => [REGIONS[id].land, ...REGIONS[id].far ?? []].flat().map(smooth);

function boxOf(shapes: readonly Shape[]) {
  const points = shapes.flat();
  const edge = (axis: 0 | 1, pick: (...values: number[]) => number) => pick(...points.map(point => point[axis]));
  const [x, y] = [edge(0, Math.min) - 24, edge(1, Math.min) - 24];
  return { x, y, width: edge(0, Math.max) + 24 - x, height: edge(1, Math.max) + 24 - y };
}
/** Retângulo que contém as ilhas da região, com uma sobra. */
export const landBox = (id: RegionId) => boxOf(REGIONS[id].land);
/** As sombras da região: a dela e a de cada arquipélago distante, com o nome do arquivo. */
export const shades = (id: RegionId) => [REGIONS[id].land, ...REGIONS[id].far ?? []].map((shapes, index) => ({ name: index ? `${id}-${index}` : id, shapes, box: boxOf(shapes) }));

// Atalhos onde a região mais perto não é a que a pessoa espera.
const SHORTCUTS: Partial<Record<RegionId, Partial<Record<Direction, RegionId>>>> = {
  hisui: { down: 'sinnoh' }, hoenn: { right: 'kanto' }, sinnoh: { up: 'hisui' },
};

/** Próxima região naquela direção; a mesma, se não houver nenhuma. */
export function travel(from: RegionId, direction: Direction): RegionId {
  const shortcut = SHORTCUTS[from]?.[direction];
  if (shortcut) return shortcut;
  return REGION_IDS[nearest(REGIONS[from].pin, REGION_IDS.map(id => REGIONS[id].pin), direction, 20)] ?? from;
}

/** Ponto mais perto naquela direção; -1, se não houver nenhum. */
function nearest([x, y]: Point, points: readonly Point[], direction: Direction, gap: number): number {
  const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[direction];
  let best = -1;
  let bestScore = Infinity;
  points.forEach(([px, py], index) => {
    const ahead = (px - x) * dx + (py - y) * dy;
    const aside = Math.abs((px - x) * dy) + Math.abs((py - y) * dx);
    if (ahead < gap || aside > ahead * 2.2) return;
    const score = ahead + aside * 1.8;
    if (score < bestScore) { bestScore = score; best = index; }
  });
  return best;
}

/** Próximo lugar da região naquela direção; o mesmo, se não houver nenhum. Sem lugar escolhido (-1), começa no mais perto do meio. */
export function nextPlace(id: RegionId, index: number, direction: Direction): number {
  const points = PLACES[id].map(({ x, y }): Point => [x, y]);
  const away = (point: Point) => apart(point, [REGIONS[id].view]);
  if (index < 0) return points.reduce((near, point, at) => (away(point) < away(points[near]) ? at : near), 0);
  const next = nearest(points[index], points, direction, 3);
  return next < 0 ? index : next;
}

/** Lugar que fica na ilha clicada, se ela for de um arquipélago distante; shape é a posição do contorno em coast(). */
export function placeOnIsle(id: RegionId, shape: number): number {
  const isle = (REGIONS[id].far ?? []).flat()[shape - REGIONS[id].land.length];
  if (!isle) return -1;
  const { x, y, width, height } = boxOf([isle]);
  const away = (place: Place) => Math.hypot(place.x - x - width / 2, place.y - y - height / 2);
  return PLACES[id].reduce((near, place, at) => (away(place) < away(PLACES[id][near]) ? at : near), 0);
}

/** Posição e zoom do mapa numa janela. Perto, a região fica do lado oposto ao da lista de jogos. */
export function camera(width: number, height: number, id: RegionId, zoomed: boolean, spot?: Pick<Place, 'x' | 'y'>) {
  const [x, y] = REGIONS[id].view;
  // De longe, o mundo inteiro cabe na janela; em formatos muito largos ou altos, vale o quanto a pintura cobre.
  let scale = Math.max(Math.min(width / 1800, height / 1012), width / ART.width, height / ART.height);
  let center: Point = [800 + (x - 800) * 0.07, 463];
  let focus: Point = [0.5, 0.5];
  if (zoomed) {
    scale = Math.max(width, (height * 16) / 9) / 820;
    center = [x, y];
    focus = [onRight(id) ? 0.69 : 0.32, 0.47];
    if (spot) {
      scale *= 1.18;
      // Perto do meio, a câmera só se inclina para o lugar; os arquipélagos distantes ela segue de vez.
      const far = Math.min(1, Math.max(0, Math.hypot(spot.x - x, spot.y - y) - 180) / 120);
      const follow = (from: number, to: number, share: number) => from + (to - from) * (share + (1 - share) * far);
      center = [follow(x, spot.x, 0.65), follow(y, spot.y, 0.8)];
      focus = [focus[0], 0.42];
    }
  }
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  return {
    scale,
    x: clamp(width * focus[0] - center[0] * scale, width - (ART.x + ART.width) * scale, -ART.x * scale),
    y: clamp(height * focus[1] - center[1] * scale, height - (ART.y + ART.height) * scale, -ART.y * scale),
  };
}
/** A região fica na metade direita do mapa: a lista de jogos abre à esquerda. */
export const onRight = (id: RegionId) => REGIONS[id].view[0] > 1000;

/** Folga entre um Pokémon que passeia e a costa. */
const SHORE = 7;
const EDGE: Point[] = [[0, 0], [SHORE, 0], [-SHORE, 0], [0, SHORE], [0, -SHORE], [5, 5], [-5, 5], [5, -5], [-5, -5]];

function inside(land: Shape, x: number, y: number): boolean {
  let odd = false;
  land.forEach(([ax, ay], index) => {
    const [bx, by] = at(land, index + 1);
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  });
  return odd;
}

/** Terra firme, longe da costa e, em Kanto e Johto, do lado certo da ilha. */
export const walkable = (id: RegionId, [x, y]: Point): boolean => REGIONS[id].land.some(land => EDGE.every(([dx, dy]) => inside(land, x + dx, y + dy))) && ownSide(id, x);

const apart = (point: Point, others: readonly Point[]) => Math.min(...others.map(other => Math.hypot(point[0] - other[0], point[1] - other[1])));
/** No lado da ilha que é da região: Kanto e Johto dividem a mesma. */
const ownSide = (id: RegionId, x: number) => !(id === 'kanto' && x < 1300) && !(id === 'johto' && x > 1286);

/** Até onde os de água se afastam da costa da região. */
const OFFSHORE = 46;
function nearLand(id: RegionId, x: number, y: number): boolean {
  return REGIONS[id].land.some(land => land.some(([ax, ay], index) => {
    const [bx, by] = at(land, index + 1);
    const part = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    return Math.hypot(x - ax - part * (bx - ax), y - ay - part * (by - ay)) < OFFSHORE;
  }));
}
/** Toda a terra do mapa, cada ilha com o seu retângulo (já com 24 de sobra): só as que têm o ponto por perto entram na conta. */
const ISLANDS = REGION_IDS.filter(id => id !== 'hisui').flatMap(id => shades(id)).flatMap(({ shapes }) => shapes).map(land => ({ land, box: boxOf([land]) }));
const onLand = (x: number, y: number) => ISLANDS.some(({ land, box }) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height
  && EDGE.some(([dx, dy]) => inside(land, x + dx, y + dy)));
/** Ilhas grandes da região, onde dá para dar uma volta: ninguém que anda começa numa ilhota. */
const MAINLAND = Object.fromEntries(REGION_IDS.map(id => {
  const sizes = REGIONS[id].land.map(land => { const { width, height } = boxOf([land]); return (width - 48) * (height - 48); });
  return [id, REGIONS[id].land.filter((_, index) => sizes[index] > Math.max(...sizes) * 0.45)];
})) as unknown as Record<RegionId, readonly Shape[]>;
/** Mar aberto perto da região, longe da areia de qualquer ilha. */
export const swimmable = (id: RegionId, [x, y]: Point): boolean => ownSide(id, x) && x > 10 && x < 1590 && y > 20 && y < 885 && !onLand(x, y) && nearLand(id, x, y);

/** Quem pisa aqui tapa um lugar famoso, e o clique num iria para o outro. */
const hides = (id: RegionId, [x, y]: Point) => PLACES[id].some(place => Math.abs(x - place.x) < 9 && y > place.y - 5 && y < place.y + 15);
/** Os lugares que ficam sobre a água, e o nome da região. */
const inTheWay = (id: RegionId, [x, y]: Point) => PLACES[id].some(place => Math.hypot(x - place.x, y - place.y) < 20)
  || REGION_IDS.some(other => Math.abs(x - REGIONS[other].pin[0]) < 60 && y > REGIONS[other].pin[1] - 14 && y < REGIONS[other].pin[1] + 40);
const free = (id: RegionId, point: Point, habitat: Habitat) => (habitat === 'sea' ? !inTheWay(id, point) && swimmable(id, point)
  : habitat === 'air' ? ownSide(id, point[0]) : !hides(id, point) && walkable(id, point));

function somewhere(id: RegionId, habitat: Habitat, random: () => number): Point {
  const { x, y, width, height } = landBox(id);
  const beyond = habitat === 'sea' ? 26 : 0;
  for (let attempt = 0; ; attempt++) {
    const point: Point = [Math.round(x - beyond + random() * (width + beyond * 2)), Math.round(y - beyond + random() * (height + beyond * 2))];
    // Nas ilhas pequenas quase todo canto tem uma cidade: depois de procurar bastante, vale o chão que houver.
    if (attempt > 3000 && walkable(id, point)) return point;
    if (free(id, point, habitat) && !(habitat === 'air' && hides(id, point)) && (habitat !== 'land' || MAINLAND[id].some(land => inside(land, ...point)))) return point;
  }
}

/** Alguém que passeia pelo mapa. */
export interface Visitor { region: RegionId; habitat: Habitat }

/** Onde cada um começa: espalhados pelo lugar em que vivem, sem ficar em cima dos outros. */
export function homes(visitors: readonly Visitor[], random = Math.random): Point[] {
  const list: Point[] = [];
  for (const { region, habitat } of visitors) {
    const options = Array.from({ length: 24 }, () => somewhere(region, habitat, random));
    list.push(options.reduce((far, point) => (apart(point, list) > apart(far, list) ? point : far)));
  }
  return list;
}

/** Próximo passeio em linha reta, sem sair do chão ou do mar, passar na frente de um lugar nem parar em cima de outro; o mesmo lugar, se não houver caminho. */
export function stroll({ region, habitat }: Visitor, from: Point, others: readonly Point[], random = Math.random): Point {
  const longest = habitat === 'air' ? 170 : 110;
  const { x, y, width, height } = landBox(region);
  for (let attempt = 0; attempt < 120; attempt++) {
    // Procura em volta dele: sorteando na região toda, quase tudo cairia longe demais.
    const to: Point = [Math.round(from[0] + (random() * 2 - 1) * longest), Math.round(from[1] + (random() * 2 - 1) * longest)];
    if (habitat === 'air' && (to[0] < x || to[0] > x + width || to[1] < y || to[1] > y + height || hides(region, to))) continue;
    if (!free(region, to, habitat)) continue;
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    // Com a ilha cheia, basta um pouco de folga e um passeio mais curto.
    const roomy = attempt < 60;
    if (distance < (roomy ? 18 : 10) || distance > longest || apart(to, others) < (roomy ? 32 : 16)) continue;
    const steps = Math.ceil(distance / 2);
    if (Array.from({ length: steps }, (_, step) => step / steps).every(part => free(region, [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part], habitat))) return to;
  }
  return from;
}
