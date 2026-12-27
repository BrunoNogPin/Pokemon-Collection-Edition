import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { shuffleStarters, STARTER_ROTATION_MS, starterTrainers } from './trainers';

describe('protagonistas da abertura', () => {
  it('tem um treinador por geração, a cada 5 segundos', () => {
    expect(starterTrainers.map(trainer => trainer.generation)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(STARTER_ROTATION_MS).toBe(5000);
  });

  it('sorteia a ordem: todos aparecem, sem começar por quem apareceu por último', () => {
    const firsts = new Map<string, number>();
    for (let round = 0; round < 3000; round++) {
      const last = starterTrainers[round % 9].id;
      const order = shuffleStarters(last);
      expect(new Set(order.map(trainer => trainer.id)).size).toBe(9);
      expect(order[0].id).not.toBe(last);
      firsts.set(order[0].id, (firsts.get(order[0].id) ?? 0) + 1);
    }
    for (const { id } of starterTrainers) expect(firsts.get(id), id).toBeGreaterThan(200);
  });

  it('todas as artes e cenários existem em public/assets', () => {
    const assetsDir = fileURLToPath(new URL('../../public/assets/', import.meta.url));
    for (const { id, art, scene } of starterTrainers) for (const file of [art, scene]) expect(existsSync(path.join(assetsDir, path.basename(file))), id).toBe(true);
  });
});
