import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { gameArt } from './art';

describe('artes por jogo', () => {
  it('logos e mascotes da leva nova estão mapeados', () => {
    expect(gameArt('red').logo).toBe('assets/red-version-logo.webp');
    expect(gameArt('yellow').mascot).toBe('assets/pikachu.webp');
    expect(gameArt('diamond').logo).toBe('assets/diamond-logo.webp');
    expect(gameArt('scarlet').logo).toBe('assets/scarlet-logo.webp');
    // Leva de 18/10: Johto/Hoenn/Sinnoh/Unova/Kalos/Alola/Galar/Paldea agora têm logo + mascote.
    expect(gameArt('gold').logo).toBe('assets/gold-logo.webp');
    expect(gameArt('gold').mascot).toBe('assets/ho-oh.webp');
    expect(gameArt('emerald').logo).toBe('assets/emerald-logo.webp');
    expect(gameArt('emerald').mascot).toBe('assets/rayquaza.webp');
    expect(gameArt('platinum').mascot).toBe('assets/giratina.webp');
    expect(gameArt('omega-ruby').mascot).toBe('assets/groudon-primal.webp');
    expect(gameArt('firered').mascot).toBe('assets/charizard-firered.webp');
    expect(gameArt('leafgreen').mascot).toBe('assets/venusaur-leafgreen.webp');
    // Leva de 18/10 (madrugada): Dialga do Diamond 2006 × Dialga BD, Let's Go com artes próprias,
    // logos Ultra Sun/Moon novas em PNG (passaram pelo enhance).
    expect(gameArt('diamond').mascot).toBe('assets/dialga.webp');
    expect(gameArt('brilliant-diamond').mascot).toBe('assets/dialga-bd.webp');
    expect(gameArt('lets-go-pikachu').mascot).toBe('assets/pikachu-letsgo.webp');
    expect(gameArt('lets-go-eevee').mascot).toBe('assets/eevee.webp');
    expect(gameArt('ultra-sun').logo).toBe('assets/ultra-sun-logo.webp');
    expect(gameArt('ultra-moon').logo).toBe('assets/ultra-moon-logo.webp');
    expect(gameArt('heartgold').mascot).toBe('assets/ho-oh-hg.webp');
    expect(gameArt('soulsilver').mascot).toBe('assets/lugia-ss.webp');
    // Legends: Z-A completo (logo + Zygarde + fundo próprio).
    expect(gameArt('legends-za').logo).toBe('assets/legends-za-logo.webp');
    expect(gameArt('legends-za').mascot).toBe('assets/zygarde.webp');
    expect(gameArt('legends-za').background).toBe('assets/bg-kalos-za.webp');
  });

  it('todos os jogos do catálogo têm logo, Pokémon de capa e fundo', () => {
    for (const group of catalog) {
      for (const game of group.games) {
        expect(gameArt(game.id), game.id).toEqual({ logo: expect.any(String), mascot: expect.any(String), background: expect.any(String) });
      }
    }
  });

  it('jogo desconhecido retorna vazio', () => {
    expect(gameArt('nao-existe')).toEqual({});
  });
});

describe('arquivos de arte sincronizados', () => {
  it('todas as artes apontadas existem em public/assets', () => {
    const assetsDir = fileURLToPath(new URL('../../public/assets/', import.meta.url));
    const seen = new Set<string>();
    for (const group of catalog) {
      for (const game of group.games) {
        const art = gameArt(game.id);
        for (const file of [art.logo, art.mascot, art.background]) {
          if (!file || seen.has(file)) continue;
          seen.add(file);
          expect(existsSync(path.join(assetsDir, path.basename(file))), file).toBe(true);
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(80);
  });
});