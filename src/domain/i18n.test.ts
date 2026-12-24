import { describe, expect, it } from 'vitest';
import texts from '../data/catalog.i18n.json';
import { catalog } from './catalog';

describe('idiomas', () => {
  it('tem sinopse de todos os lançamentos em cada idioma', () => {
    for (const synopses of Object.values(texts)) {
      expect(Object.keys(synopses).sort()).toEqual(catalog.map(group => group.id).sort());
    }
  });
});
