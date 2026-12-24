import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nextStarterIndex, STARTER_ROTATION_MS, starterTrainers } from './trainers';

describe('carrossel de protagonistas do Start', () => {
  it('tem 9 treinadores em ordem de geração', () => {
    expect(starterTrainers).toHaveLength(9);
    const generations = starterTrainers.map(t => t.generation);
    expect(generations).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('gira em círculo a cada 5 segundos', () => {
    expect(STARTER_ROTATION_MS).toBe(5000);
    expect(nextStarterIndex(0)).toBe(1);
    expect(nextStarterIndex(starterTrainers.length - 1)).toBe(0);
  });

  it('todas as artes do carrossel existem em public/assets', () => {
    const assetsDir = fileURLToPath(new URL('../../public/assets/', import.meta.url));
    for (const trainer of starterTrainers) {
      expect(existsSync(path.join(assetsDir, path.basename(trainer.art))), trainer.id).toBe(true);
    }
  });
});
