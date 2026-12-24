import { describe, expect, it } from 'vitest';
import { catalog, gameCount, moveGroup, moveVersion, orderedGroups, selectedGame, wrap } from './catalog';

describe('catálogo', () => {
  it('contém 22 grupos e 39 versões com identificadores únicos', () => {
    expect(catalog).toHaveLength(22);
    expect(gameCount).toBe(39);
    const groupIds = catalog.map(group => group.id);
    const gameIds = catalog.flatMap(group => group.games.map(game => game.id));
    expect(new Set(groupIds).size).toBe(groupIds.length);
    expect(new Set(gameIds).size).toBe(gameIds.length);
  });

  it('mantém metadados editoriais obrigatórios em cada grupo', () => {
    for (const group of catalog) {
      expect(group.region, group.id).toBeTruthy();
      expect(group.platform, group.id).toBeTruthy();
      expect(group.year, group.id).toBeGreaterThanOrEqual(1996);
      expect(group.synopsis.length, group.id).toBeGreaterThan(80);
      expect(group.games.length, group.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('ordena por ano de lançamento', () => {
    const release = orderedGroups();
    expect(release[0].id).toBe('rel-red-green-blue');
    expect(release.at(-1)?.id).toBe('rel-legends-za');
  });
});

describe('navegação', () => {
  it('preenche o índice e aceita movimentos com wrap-around', () => {
    expect(wrap(-1, 5)).toBe(4);
    expect(wrap(5, 5)).toBe(0);
  });

  it('navega entre grupos preservando a versão escolhida', () => {
    const initial = { groupId: 'rel-red-green-blue', versions: { 'rel-red-green-blue': 'blue' } };
    const next = moveGroup(initial, 1);
    expect(next.groupId).toBe('rel-yellow');
    expect(next.versions['rel-red-green-blue']).toBe('blue');
  });

  it('navega entre versões com wrap-around', () => {
    const initial = { groupId: 'rel-red-green-blue', versions: { 'rel-red-green-blue': 'blue' } };
    expect(moveVersion(initial, 1).versions['rel-red-green-blue']).toBe('red');
    expect(moveVersion(initial, -1).versions['rel-red-green-blue']).toBe('green');
  });

  it('retorna a primeira versão quando nenhuma foi escolhida', () => {
    const group = catalog[0];
    expect(selectedGame(group, { groupId: group.id, versions: {} }).id).toBe('red');
  });
});