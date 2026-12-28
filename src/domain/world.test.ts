import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { habitatOf } from './habitat';
import { WORLD_TEXTS } from './i18nMap';
import { labels } from './placeLabels';
import { PLACES, placeText } from './places';
import { THEMES } from './theme';
import { ART, camera, homes, nextPlace, regionOf, REGION_IDS, REGIONS, shades, smooth, stroll, swimmable, travel, walkable, type RegionId } from './world';

describe('mapa-múndi', () => {
  it('tem as mesmas regiões do catálogo, com cores e textos em todos os idiomas', () => {
    expect([...new Set(catalog.map(group => regionOf(group.region)))].sort()).toEqual([...REGION_IDS].sort());
    for (const id of REGION_IDS) {
      expect(THEMES[REGIONS[id].theme]).toBeDefined();
      for (const texts of Object.values(WORLD_TEXTS)) expect(texts[id]).toBeTruthy();
    }
  });

  it('cada lugar tem um Pokémon próprio na região, com figura, e fica dentro do mapa', () => {
    for (const places of Object.values(PLACES)) {
      expect(new Set(places.map(({ species }) => species)).size).toBe(places.length);
      for (const { species, x, y } of places) {
        expect(existsSync(`public/sprites/${species}.webp`)).toBe(true);
        expect(x > 0 && x < 1600 && y > 0 && y < 900).toBe(true);
      }
    }
  });

  it('as setas alcançam todas as regiões a partir de Kanto', () => {
    const reached = new Set<RegionId>(['kanto']);
    for (const id of reached) for (const direction of ['left', 'right', 'up', 'down'] as const) reached.add(travel(id, direction));
    expect(reached.size).toBe(REGION_IDS.length);
  });

  it('a câmera nunca mostra além da pintura', () => {
    for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [2560, 1080], [3440, 1440]]) {
      for (const id of REGION_IDS) for (const spot of [undefined, ...PLACES[id]]) for (const zoomed of [false, true]) {
        const { x, y, scale } = camera(width, height, id, zoomed, spot);
        expect(ART.x * scale + x).toBeLessThanOrEqual(0.01);
        expect(ART.y * scale + y).toBeLessThanOrEqual(0.01);
        expect((ART.x + ART.width) * scale + x).toBeGreaterThanOrEqual(width - 0.01);
        expect((ART.y + ART.height) * scale + y).toBeGreaterThanOrEqual(height - 0.01);
      }
    }
  });

  it('de longe, o nome de todas as regiões aparece na janela', () => {
    for (const [width, height] of [[1920, 1080], [1024, 768], [2560, 1080], [3440, 1440]]) {
      for (const from of REGION_IDS) for (const id of REGION_IDS) {
        const { x, y, scale } = camera(width, height, from, false);
        const [px, py] = [REGIONS[id].pin[0] * scale + x, REGIONS[id].pin[1] * scale + y];
        expect(px > 40 && px < width - 40 && py > 10 && py < height - 40).toBe(true);
      }
    }
  });

  it('o contorno cabe na sombra, e cada sombra tem o seu desenho', () => {
    for (const id of REGION_IDS) for (const { name, shapes, box } of shades(id)) {
      if (id !== 'hisui') expect(existsSync(`Assets/_standard/mapa/sombra-${name}.webp`), name).toBe(true);
      const numbers = shapes.map(smooth).join(' ').match(/-?[\d.]+/g)!.map(Number);
      const xs = numbers.filter((_, index) => index % 2 === 0);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(box.x);
      expect(Math.max(...xs)).toBeLessThanOrEqual(box.x + box.width);
    }
  });

  it('cada lugar tem nome próprio e uma lembrança curta em todos os idiomas', () => {
    for (const language of ['pt-BR', 'en', 'es', 'ja'] as const) for (const id of REGION_IDS) {
      const texts = PLACES[id].map((_, index) => placeText(language, id, index));
      expect(new Set(texts.map(({ name }) => name)).size, `${language} ${id}`).toBe(texts.length);
      for (const { name, memory } of texts) {
        expect(name.length > 0 && name.length <= 26, name).toBe(true);
        expect(memory.length > 5 && memory.length <= 110, memory).toBe(true);
      }
    }
  });

  it('as setas chegam a todos os lugares da região', () => {
    for (const id of REGION_IDS) {
      const start = nextPlace(id, -1, 'right');
      const reached = new Set([start]);
      for (const index of reached) for (const direction of ['left', 'right', 'up', 'down'] as const) reached.add(nextPlace(id, index, direction));
      expect(PLACES[id].filter((_, index) => !reached.has(index)).map(({ species }) => placeText('en', id, PLACES[id].findIndex(place => place.species === species)).name), id).toEqual([]);
    }
  });

  it('os nomes dos lugares não se cobrem, e quase todos cabem', () => {
    let hidden = 0;
    for (const language of ['pt-BR', 'en', 'es', 'ja'] as const) for (const id of REGION_IDS) {
      hidden += labels(PLACES[id], PLACES[id].map((_, index) => placeText(language, id, index).name), 0.27).filter(side => side === 'none').length;
    }
    expect(hidden / 4).toBeLessThan(12);
  });

  it.each(['land', 'sea', 'air'] as const)('%s: passeia no lugar dele, sem parar sobre um lugar famoso', habitat => {
    // Sorteio sempre igual: o teste não passa nem falha por acaso.
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const region of REGION_IDS) {
      const visitor = { region, habitat };
      const places = homes(Array(6).fill(visitor), random);
      let moved = 0;
      for (let turn = 0; turn < 60; turn++) {
        const index = turn % 6;
        const from = places[index];
        const to = stroll(visitor, from, places.filter((_, other) => other !== index), random);
        if (to !== from) moved++;
        for (let part = 0; part <= 1; part += 0.1) {
          const point = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part] as const;
          // 1 unidade de folga: o passeio é conferido a cada 2.
          const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [point[0] + dx, point[1] + dy] as const);
          if (habitat !== 'air') expect(near.some(place => (habitat === 'sea' ? swimmable : walkable)(region, place)), region).toBe(true);
        }
        expect(PLACES[region].every(({ x, y }) => Math.hypot(to[0] - x, to[1] - y) > 4)).toBe(true);
        places[index] = to;
      }
      expect(moved, region).toBeGreaterThan(20);
    }
  });

  it('sabe quem nada, quem voa e quem anda', () => {
    expect([130, 131, 7].map(species => habitatOf(species))).toEqual(['sea', 'sea', 'sea']);
    expect([6, 94, 279, 384].map(species => habitatOf(species))).toEqual(['air', 'air', 'air', 'air']);
    expect([25, 84, 260].map(species => habitatOf(species))).toEqual(['land', 'land', 'sea']);
    expect(habitatOf(131, true)).toBe('land');
  });
});
