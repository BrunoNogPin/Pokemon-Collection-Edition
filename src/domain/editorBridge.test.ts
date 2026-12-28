import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const file = require.resolve('../../electron/trainers.cjs');
const { editPokemon, pokemonChoices, keepPokemon, readBoxes } = require(file);
/** Como se o launcher tivesse sido aberto de novo. */
const reopened = () => { delete require.cache[file]; return require(file); };
const root = mkdtempSync(path.join(tmpdir(), 'editor-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// Precisa do leitor de saves já montado (node scripts/build-savetool.mjs).
describe.skipIf(!existsSync(path.resolve('tools/savetool/savetool.exe')))('editor nas caixas do launcher', () => {
  const at = { paths: { savesDir: root }, language: 'pt-BR', gameId: 'launcher', box: 0, index: 3, species: 0, madeFor: 'sword' };

  it('cria, guarda e edita de novo, com uma cópia do arquivo antes', async () => {
    const { choices } = await pokemonChoices(root, { ...at, kind: 'species' });
    expect(choices.some((choice: { id: number }) => choice.id === 25)).toBe(true);
    const made = await editPokemon(root, { ...at, changes: [{ op: 'species', value: 25 }, { op: 'level', value: 60 }, { op: 'shiny', value: 1 }] });
    expect(made).toMatchObject({ ok: true, legal: true, mon: { species: 25, level: 60, shiny: true } });
    expect(await keepPokemon(root, { ...at, draft: made.draft })).toMatchObject({ ok: true, placed: [{ box: 0, index: 3 }] });

    const known = { ...at, species: 25, madeFor: undefined };
    const changed = await editPokemon(root, { ...known, changes: [{ op: 'nickname', text: 'Raio' }] });
    expect((await reopened().keepPokemon(root, { ...known, draft: changed.draft })).ok).toBe(true);
    expect((await readBoxes(root, known)).boxes[0].mons).toMatchObject([{ index: 3, nickname: 'Raio' }]);
    expect(readdirSync(path.join(root, 'backups', 'launcher'))).toHaveLength(1);
  });

  it('jogos de Game Boy, evoluções por troca e acerto', async () => {
    const make = async (madeFor: string, species: number, ...more: object[]) => {
      const first = await editPokemon(root, { ...at, index: 9, madeFor, changes: [{ op: 'species', value: species }] });
      return more.length === 0 ? first : editPokemon(root, { ...at, index: 9, madeFor, draft: first.draft, changes: more });
    };
    expect(await make('crystal', 25, { op: 'level', value: 40 })).toMatchObject({ ok: true, legal: true, mon: { level: 40 } });
    // O nome é o da espécie, e não o de antes de evoluir.
    expect(await make('emerald', 6)).toMatchObject({ legal: true, nicknamed: false, mon: { nickname: 'CHARIZARD' } });
    expect(await make('brilliant-diamond', 94)).toMatchObject({ legal: true, mon: { nickname: 'Gengar' } });
    expect(await make('lets-go-eevee', 25, { op: 'level', value: 50 })).toMatchObject({ legal: true });
    // Acertar tira só o golpe que ele não aprende.
    const odd = await make('emerald', 257, { op: 'level', value: 60 }, { op: 'move', index: 0, value: 57 }, { op: 'move', index: 1, value: 299 }, { op: 'move', index: 2, value: 332 });
    expect(odd.legal).toBe(false);
    const fixed = await editPokemon(root, { ...at, index: 9, madeFor: 'emerald', draft: odd.draft, changes: [{ op: 'repair' }] });
    expect(fixed).toMatchObject({ legal: true, mon: { nickname: 'BLAZIKEN', level: 60 } });
    const moves = fixed.mon.moves.map((move: { id: number }) => move.id);
    expect(moves).toEqual(expect.arrayContaining([299, 332]));
    expect(moves).not.toContain(57);
  });

  it('Alfa: só nos dois Legends, liga e desliga, e avisa sem impedir', async () => {
    const make = async (madeFor: string, ...more: object[]) => {
      const first = await editPokemon(root, { ...at, index: 12, madeFor, changes: [{ op: 'species', value: 25 }] });
      return more.length === 0 ? first : editPokemon(root, { ...at, index: 12, madeFor, draft: first.draft, changes: more });
    };
    for (const [index, game] of [[13, 'legends-arceus'], [14, 'legends-za']] as const) {
      const on = await make(game, { op: 'alpha', value: 1 });
      expect(on).toMatchObject({ ok: true, mon: { sheet: { alpha: true } } });
      expect(on.fields).toContain('alpha');
      expect(await make(game, { op: 'alpha', value: 1 }, { op: 'alpha', value: 0 })).toMatchObject({ mon: { sheet: { alpha: false } } });
      expect(await keepPokemon(root, { ...at, index, madeFor: game, draft: on.draft })).toMatchObject({ ok: true });
      expect(await editPokemon(root, { ...at, index, species: 25, madeFor: undefined, changes: [] })).toMatchObject({ mon: { sheet: { alpha: true } } });
      // Acertar mantém a marca: há um encontro de Alfa para ele.
      const fixed = await make(game, { op: 'alpha', value: 1 }, { op: 'repair' });
      expect(fixed.ok ? fixed.mon.sheet.alpha : fixed.error).toBe(true);
    }
    expect((await make('scarlet')).fields).not.toContain('alpha');
  });

  it('recusa um pedido sem sentido ou de uma casa que mudou', async () => {
    expect((await editPokemon(root, { ...at, gameId: '../x', changes: [] })).ok).toBe(false);
    expect((await editPokemon(root, { ...at, species: 6, changes: [] })).ok).toBe(false);
    expect((await keepPokemon(root, { ...at, draft: 'lixo' })).ok).toBe(false);
  });
});
