import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const { readOptions, writeOptions, readCheats, writeCheats, readVolume, writeVolume } = createRequire(import.meta.url)('../../electron/fulldex-options.cjs');
const { applyPermission } = createRequire(import.meta.url)('../../electron/cheats.cjs');

let root: string;
beforeEach(() => { root = mkdtempSync(path.join(os.tmpdir(), 'opcoes-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const emerald = () => ({ gameId: 'emerald', engine: 'gba', rom: '', saves: root, folder: root });
const file = (name: string) => readFileSync(path.join(root, name), 'utf8');

describe('opções dos jogos do FullDex', () => {
  it('muda só a opção pedida e a repete no arquivo geral do FullDex', () => {
    writeFileSync(path.join(root, 'gba-settings.ini'), 'ff_speed=4\nbuttons=labels\n');
    writeOptions(emerald(), { scaling: 'smooth', ff_speed: 'invalido' });
    expect(file('gba-settings.ini')).toBe('ff_speed=4\nbuttons=labels\nscaling=smooth\n');
    expect(file('settings.cfg')).toBe('smooth=1\n');
    expect(readOptions(emerald()).find((option: { id: string }) => option.id === 'ff_speed').value).toBe('4');
  });

  it('liga e desliga trapaças sem apagar as que a pessoa adicionou', () => {
    writeCheats(emerald(), ['money']);
    writeFileSync(path.join(root, 'cheats', 'emerald-on.txt'), `MEU CODIGO\n${file('cheats/emerald-on.txt')}`);
    expect(readCheats(emerald()).filter((cheat: { on: boolean }) => cheat.on).map((cheat: { id: string }) => cheat.id)).toEqual(['money']);
    writeCheats(emerald(), []);
    expect(file('cheats/emerald-on.txt')).toBe('MEU CODIGO\n');
  });

  it('sem a permissão os cheats ficam guardados, e voltam com ela', () => {
    const on = () => readCheats(emerald()).filter((cheat: { on: boolean }) => cheat.on).map((cheat: { id: string }) => cheat.id);
    writeCheats(emerald(), ['money', 'pp']);
    applyPermission(emerald(), { readCheats, writeCheats }, false);
    expect(on()).toEqual([]);
    applyPermission(emerald(), { readCheats, writeCheats }, false);
    applyPermission(emerald(), { readCheats, writeCheats }, true);
    expect(on().sort()).toEqual(['money', 'pp']);
    applyPermission(emerald(), { readCheats, writeCheats }, true);
    expect(on().sort()).toEqual(['money', 'pp']);
  });

  it('nos jogos de Game Boy, mostra só o que vale neles', () => {
    const yellow = { ...emerald(), gameId: 'yellow' };
    const ids = readOptions(yellow).map((option: { id: string }) => option.id);
    expect(ids).toContain('widescreen');
    expect(ids).not.toContain('item_popups');
    expect(readCheats(yellow)).toEqual([]);
  });

  it('traz o volume do FullDex uma vez e deixa o dele no máximo', () => {
    writeFileSync(path.join(root, 'settings.cfg'), 'volume=50\n');
    expect(readVolume(emerald())).toBe(50);
    expect(file('settings.cfg')).toBe('volume=100\n');
    writeVolume(emerald(), 30);
    expect(readVolume(emerald())).toBe(30);
  });
});
