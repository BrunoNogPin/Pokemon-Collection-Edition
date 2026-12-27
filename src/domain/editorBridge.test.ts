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

  it('recusa um pedido sem sentido ou de uma casa que mudou', async () => {
    expect((await editPokemon(root, { ...at, gameId: '../x', changes: [] })).ok).toBe(false);
    expect((await editPokemon(root, { ...at, species: 6, changes: [] })).ok).toBe(false);
    expect((await keepPokemon(root, { ...at, draft: 'lixo' })).ok).toBe(false);
  });
});
