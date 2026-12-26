import { describe, expect, it } from 'vitest';
import { moveFacts } from '../components/MonSheet';

describe('dados dos golpes na ficha', () => {
  it('usa a força da geração do Pokémon', () => {
    expect(moveFacts(13, 0, 9)).toMatchObject({ power: 80, accuracy: 100 });
    expect(moveFacts(13, 0, 1)).toMatchObject({ power: 80, accuracy: 75 });
  });
  it('até a terceira geração, é o tipo que diz se o golpe é físico ou especial', () => {
    const [old, today] = [moveFacts(7, 9, 3), moveFacts(7, 9, 4)]; // Fire Punch
    expect(old?.kind).not.toBe(today?.kind);
  });
  it('não inventa dados de um golpe desconhecido', () => {
    expect(moveFacts(99999, 0, 9)).toBeFalsy();
  });
});
