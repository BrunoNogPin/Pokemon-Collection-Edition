import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { flavorsOf } from './dexTexts';

const read = (name: string) => JSON.parse(fs.readFileSync(`src/data/dex/${name}.json`, 'utf8'));

describe('textos da Pokédex', () => {
  it('todos os 1025 têm categoria e descrição nos idiomas do launcher', () => {
    const known = new Set(catalog.flatMap(group => group.games.map(game => game.id)));
    for (const language of ['pt', 'en', 'es', 'ja']) {
      const { genus, texts } = read(language);
      for (let species = 1; species <= 1025; species += 1) {
        expect(genus[species], `${language} ${species}`).toBeTruthy();
        expect(texts[species]?.length, `${language} ${species}`).toBeGreaterThan(0);
        for (const [games] of texts[species]) for (const id of games.split(' ')) if (!known.has(id)) throw new Error(`${language} ${species}: ${id}`);
      }
    }
  });
  it('o português tem as mesmas descrições do inglês, todas traduzidas', () => {
    const [portuguese, english] = [read('pt'), read('en')];
    for (const [species, list] of Object.entries(english.texts as Record<string, [string, string][]>)) {
      expect(portuguese.texts[species].map(([games]: [string, string]) => games), species).toEqual(list.map(([games]) => games));
      list.forEach(([, text], at) => { if (portuguese.texts[species][at][1] === text) throw new Error(`${species}: ${text}`); });
    }
  });
  it('põe na frente a descrição do jogo pedido', () => {
    const texts = read('en');
    expect(flavorsOf(texts, 25, ['yellow'])[0].games).toBe('Yellow');
    expect(flavorsOf(texts, 25)[0].games).toContain('Z-A');
    expect(flavorsOf(texts, 99999)).toEqual([]);
  });
});
