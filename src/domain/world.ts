// Mapa-múndi: onde fica cada região e cada lugar famoso, em unidades do desenho (1600 x 900).
// Só dados e contas, sem imports além de tipos: scripts/build-map-shades.mjs também usa este arquivo.
import type { Habitat } from './habitat';

export type RegionId = 'kanto' | 'johto' | 'hoenn' | 'sinnoh' | 'hisui' | 'unova' | 'kalos' | 'alola' | 'galar' | 'paldea';
export type Point = readonly [x: number, y: number];
/** Lugar famoso; o número é o do Pokémon que aparece nele e também o identifica dentro da região. */
export type Spot = readonly [species: number, x: number, y: number];

interface Region {
  /** Onde fica o nome no mapa. */
  pin: Point;
  /** Para onde a câmera olha ao entrar. */
  view: Point;
  /** Jogo que empresta as cores. */
  theme: string;
  /** Contorno das ilhas, simplificado. */
  land: Point[][];
  spots: Spot[];
}

/** A pintura vai além do desenho, para sobrar mar em qualquer formato de janela. */
export const ART = { x: -240, y: -135, width: 2080, height: 1170 };

const HOKKAIDO: Point[][] = [
  [[1200, 130], [1265, 95], [1330, 55], [1390, 75], [1465, 95], [1500, 150], [1455, 205], [1400, 215], [1350, 250], [1290, 230], [1235, 220], [1190, 180]],
  [[1510, 65], [1550, 50], [1575, 85], [1540, 110]],
];
const HONSHU: Point[] = [[1330, 335], [1400, 318], [1470, 335], [1520, 380], [1515, 440], [1535, 490], [1490, 525], [1462, 470], [1430, 475], [1420, 520], [1370, 530], [1320, 500], [1270, 545], [1215, 530], [1195, 485], [1150, 470], [1160, 400], [1215, 355], [1280, 370]];

export const REGIONS: Record<RegionId, Region> = {
  kanto: {
    pin: [1440, 332], view: [1425, 455], theme: 'red',
    land: [HONSHU, [[1395, 570], [1430, 565], [1440, 592], [1408, 600]]],
    spots: [[137, 1432, 411], [105, 1493, 397], [151, 1473, 524], [150, 1419, 583], [149, 1335, 361]],
  },
  johto: {
    pin: [1205, 562], view: [1195, 460], theme: 'gold',
    land: [HONSHU, [[1075, 470], [1097, 465], [1102, 485], [1080, 490]], [[1108, 510], [1130, 505], [1136, 526], [1112, 530]], [[1062, 515], [1082, 511], [1086, 530], [1066, 535]], [[1088, 550], [1108, 546], [1113, 564], [1092, 568]]],
    spots: [[250, 1227, 402], [130, 1261, 390], [52, 1232, 507], [249, 1088, 521], [25, 1312, 416]],
  },
  hoenn: {
    pin: [1050, 790], view: [1150, 725], theme: 'emerald',
    land: [[[965, 660], [1030, 620], [1100, 630], [1140, 665], [1130, 715], [1155, 755], [1120, 790], [1060, 800], [1000, 785], [950, 730]], [[1210, 655], [1250, 645], [1275, 675], [1255, 705], [1215, 700]], [[1285, 745], [1325, 735], [1340, 765], [1300, 780]], [[1190, 815], [1215, 810], [1222, 832], [1195, 838]]],
    spots: [[323, 1057, 686], [382, 1243, 669], [386, 1315, 748], [384, 1206, 800]],
  },
  sinnoh: {
    pin: [1395, 228], view: [1365, 155], theme: 'platinum', land: HOKKAIDO,
    spots: [[483, 1367, 90], [480, 1289, 104], [481, 1234, 176], [482, 1439, 180], [485, 1544, 80]],
  },
  hisui: {
    pin: [1262, 62], view: [1345, 155], theme: 'legends-arceus', land: HOKKAIDO,
    spots: [[493, 1367, 90], [487, 1337, 150], [481, 1234, 176]],
  },
  unova: {
    pin: [285, 462], view: [285, 300], theme: 'black2',
    land: [[[150, 250], [205, 175], [290, 160], [345, 190], [420, 185], [430, 250], [395, 300], [440, 345], [415, 420], [352, 425], [325, 365], [290, 372], [272, 440], [195, 425], [170, 360], [120, 320]]],
    spots: [[582, 402, 345], [519, 307, 397], [637, 227, 317], [643, 193, 208]],
  },
  kalos: {
    pin: [865, 572], view: [800, 480], theme: 'x',
    land: [[[722, 408], [785, 372], [850, 378], [915, 410], [945, 470], [925, 545], [870, 580], [800, 585], [745, 610], [700, 600], [712, 530], [660, 490], [668, 440]]],
    spots: [[695, 819, 415], [676, 703, 480], [448, 662, 421], [716, 775, 545], [678, 915, 493]],
  },
  alola: {
    pin: [300, 803], view: [285, 712], theme: 'sun',
    land: [[[130, 650], [180, 625], [215, 655], [195, 700], [145, 705]], [[255, 610], [300, 600], [320, 640], [285, 665], [250, 645]], [[330, 690], [390, 665], [440, 700], [420, 760], [355, 765], [320, 735]], [[205, 760], [250, 740], [280, 775], [245, 810], [200, 800]]],
    spots: [[793, 262, 698], [785, 175, 649], [758, 284, 630], [791, 383, 710], [789, 242, 772]],
  },
  galar: {
    pin: [740, 262], view: [722, 195], theme: 'sword',
    land: [[[690, 50], [745, 45], [765, 95], [735, 130], [770, 165], [775, 220], [810, 262], [798, 318], [735, 340], [665, 334], [640, 292], [675, 250], [650, 205], [665, 150], [645, 100]]],
    spots: [[879, 721, 75], [6, 716, 132], [884, 711, 194], [890, 702, 310]],
  },
  paldea: {
    pin: [610, 806], view: [660, 700], theme: 'scarlet',
    land: [[[545, 625], [610, 585], [690, 590], [750, 605], [785, 650], [768, 712], [735, 765], [690, 812], [610, 808], [550, 760], [532, 690]]],
    spots: [[1007, 654, 698], [906, 659, 772], [978, 586, 651], [939, 762, 686]],
  },
};
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
/** Região do mapa pelo nome que ela tem no catálogo. */
export const regionOf = (name: string) => name.toLowerCase() as RegionId;

/** Kanto e Johto dividem a mesma ilha: cada uma usa a sua metade. */
export const HALVES: Partial<Record<RegionId, string>> = {
  johto: 'M1000,250H1318L1300,600H1000Z',
  kanto: 'M1318,250H1600V640H1300Z',
};

const at = <T,>(list: readonly T[], index: number) => list[(index + list.length) % list.length];

function smooth(points: readonly Point[]): string {
  return points.reduce((path, point, index) => {
    const [before, next, after] = [at(points, index - 1), at(points, index + 1), at(points, index + 2)];
    return `${path}C${point[0] + (next[0] - before[0]) / 6},${point[1] + (next[1] - before[1]) / 6} ${next[0] - (after[0] - point[0]) / 6},${next[1] - (after[1] - point[1]) / 6} ${next}`;
  }, `M${points[0]}`) + 'Z';
}

/** Recorta a costa. O "sorteio" é sempre o mesmo: a pintura do mapa foi feita sobre este contorno. */
function rough(points: readonly Point[], seed: number): Point[] {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647 - 0.5;
  let result = [...points];
  for (const bend of [16, 8]) {
    result = result.flatMap((from, index): Point[] => {
      const to = at(result, index + 1);
      const reach = Math.min(bend, Math.hypot(to[0] - from[0], to[1] - from[1]) / 3) * 2;
      return [from, [Math.round((from[0] + to[0]) / 2 + random() * reach), Math.round((from[1] + to[1]) / 2 + random() * reach)]];
    });
  }
  return result;
}

/** Contorno das ilhas de uma região, em caminhos de SVG. */
export function coast(id: RegionId): string[] {
  return REGIONS[id].land.map((points, index) => {
    // A ilha de Kanto e Johto foi desenhada como a primeira de Kanto; as ilhotas de Johto contam do zero. Hisui é Sinnoh.
    const owner = points === HONSHU ? 'kanto' : id === 'hisui' ? 'sinnoh' : id;
    const order = id === 'johto' && owner === 'johto' ? index - 1 : index;
    return smooth(rough(points, owner.length * 991 + order * 77 + owner.charCodeAt(0)));
  });
}

/** Retângulo que contém as ilhas da região, com uma sobra: é o tamanho da sombra dela. */
export function landBox(id: RegionId) {
  const points = REGIONS[id].land.flat();
  const edge = (axis: 0 | 1, pick: (...values: number[]) => number) => pick(...points.map(point => point[axis]));
  const [x, y] = [edge(0, Math.min) - 24, edge(1, Math.min) - 24];
  return { x, y, width: edge(0, Math.max) + 24 - x, height: edge(1, Math.max) + 24 - y };
}

// Atalhos onde a região mais perto não é a que a pessoa espera.
const SHORTCUTS: Partial<Record<RegionId, Partial<Record<'left' | 'right' | 'up' | 'down', RegionId>>>> = {
  hisui: { down: 'sinnoh' }, hoenn: { right: 'kanto' }, sinnoh: { up: 'hisui' },
};

/** Próxima região naquela direção; a mesma, se não houver nenhuma. */
export function travel(from: RegionId, direction: 'left' | 'right' | 'up' | 'down'): RegionId {
  const shortcut = SHORTCUTS[from]?.[direction];
  if (shortcut) return shortcut;
  const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[direction];
  const [x, y] = REGIONS[from].pin;
  let best = from;
  let bestScore = Infinity;
  for (const id of REGION_IDS) {
    const [px, py] = REGIONS[id].pin;
    const ahead = (px - x) * dx + (py - y) * dy;
    const aside = Math.abs((px - x) * dy) + Math.abs((py - y) * dx);
    if (id === from || ahead < 20 || aside > ahead * 2.2) continue;
    const score = ahead + aside * 1.8;
    if (score < bestScore) { bestScore = score; best = id; }
  }
  return best;
}

/** Posição e zoom do mapa numa janela. Perto, a região fica do lado oposto ao da lista de jogos. */
export function camera(width: number, height: number, id: RegionId, zoomed: boolean, spot?: Spot) {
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
      center = [x * 0.35 + spot[1] * 0.65, y * 0.2 + spot[2] * 0.8];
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

/** Folga entre um Pokémon que passeia e a costa: cobre o recorte da pintura, que foge um pouco do contorno. */
const SHORE = 13;
const EDGE: Point[] = [[0, 0], [SHORE, 0], [-SHORE, 0], [0, SHORE], [0, -SHORE], [9, 9], [-9, 9], [9, -9], [-9, -9]];

function inside(land: readonly Point[], x: number, y: number): boolean {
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
const ownSide = (id: RegionId, x: number) => !(id === 'kanto' && x < 1330) && !(id === 'johto' && x > 1290);

/** Até onde os de água se afastam da costa da região. */
const OFFSHORE = 46;
function nearLand(id: RegionId, x: number, y: number): boolean {
  return REGIONS[id].land.some(land => land.some(([ax, ay], index) => {
    const [bx, by] = at(land, index + 1);
    const part = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    return Math.hypot(x - ax - part * (bx - ax), y - ay - part * (by - ay)) < OFFSHORE;
  }));
}
/** Mar aberto perto da região, longe da areia de qualquer ilha. */
export const swimmable = (id: RegionId, [x, y]: Point): boolean => ownSide(id, x) && x > 10 && x < 1590 && y > 20 && y < 885 && nearLand(id, x, y)
  && REGION_IDS.every(other => REGIONS[other].land.every(land => EDGE.every(([dx, dy]) => !inside(land, x + dx, y + dy))));

/** Quem pisa aqui tapa um lugar famoso, e o clique num iria para o outro. */
const hides = (id: RegionId, [x, y]: Point) => REGIONS[id].spots.some(([, sx, sy]) => Math.abs(x - sx) < 17 && y > sy - 8 && y < sy + 27);
/** Castelos e torres que ficam sobre a água, e o nome da região. */
const inTheWay = (id: RegionId, [x, y]: Point) => REGIONS[id].spots.some(([, sx, sy]) => Math.hypot(x - sx, y - sy) < 30)
  || REGION_IDS.some(other => Math.abs(x - REGIONS[other].pin[0]) < 60 && y > REGIONS[other].pin[1] - 14 && y < REGIONS[other].pin[1] + 40);
const free = (id: RegionId, point: Point, habitat: Habitat) => (habitat === 'sea' ? swimmable(id, point) && !inTheWay(id, point)
  : habitat === 'air' ? ownSide(id, point[0]) : walkable(id, point) && !hides(id, point));

function somewhere(id: RegionId, habitat: Habitat, random: () => number): Point {
  const { x, y, width, height } = landBox(id);
  const beyond = habitat === 'sea' ? 26 : 0;
  for (;;) {
    const point: Point = [Math.round(x - beyond + random() * (width + beyond * 2)), Math.round(y - beyond + random() * (height + beyond * 2))];
    if (free(id, point, habitat) && !(habitat === 'air' && hides(id, point))) return point;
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
  for (let attempt = 0; attempt < 40; attempt++) {
    const to = somewhere(region, habitat, random);
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    // Com a ilha cheia, basta um pouco de folga.
    if (distance < 18 || distance > longest || apart(to, others) < (attempt < 20 ? 32 : 20)) continue;
    const steps = Math.ceil(distance / 2);
    if (Array.from({ length: steps }, (_, step) => step / steps).every(part => free(region, [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part], habitat))) return to;
  }
  return from;
}
