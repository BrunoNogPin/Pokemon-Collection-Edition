import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isTextKey } from './i18n';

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
    const idsOf = (gameId: string) => readOptions({ ...emerald(), gameId }).map((option: { id: string }) => option.id);
    expect(idsOf('emerald')).not.toContain('fill_sides'); // só o nosso FullDex preenche
    writeFileSync(path.join(root, 'Pokemon Fulldex Launcher.exe'), '');
    expect(idsOf('emerald')).toContain('fill_sides');
    for (const gameId of ['red', 'yellow', 'silver', 'crystal']) {
      expect(idsOf(gameId), gameId).toEqual(expect.arrayContaining(['widescreen', 'fill_sides', 'gb_zoom', 'run_b', 'instant_text', 'reusable_tms']));
      expect(idsOf(gameId), gameId).not.toContain('item_popups');
    }
    // As cores e o dia e noite já são dos jogos de Johto; o Pikachu já segue em Yellow.
    expect(idsOf('silver')).not.toContain('full_colour');
    expect(idsOf('silver')).not.toContain('day_night');
    expect(idsOf('silver')).toContain('follower');
    expect(idsOf('yellow')).not.toContain('follower');
    expect(idsOf('yellow')).toContain('full_colour');
  });

  it('nos jogos de DS, as opções do nosso FullDex só aparecem com ele instalado', () => {
    const ds = (gameId: string) => ({ ...emerald(), gameId, engine: 'ds' });
    const idsOf = (gameId: string) => readOptions(ds(gameId)).map((option: { id: string }) => option.id);
    expect(idsOf('black')).toEqual(expect.arrayContaining(['zoom_level', 'battle_zoom', 'both_versions', 'clock_shift']));
    expect(idsOf('platinum')).not.toContain('battle_zoom');
    expect(idsOf('black')).not.toContain('touch_panel');
    writeFileSync(path.join(root, 'Pokemon Fulldex Launcher.exe'), '');
    expect(idsOf('black')).toContain('touch_panel');
    // Os lados dos menus fazem parte da tela larga: não são uma opção à parte.
    expect(idsOf('black')).toContain('wide');
    expect(idsOf('black')).not.toContain('menu_fill');
    expect(idsOf('soulsilver')).not.toContain('touch_panel');
    for (const id of new Set(['black', 'platinum', 'soulsilver'].flatMap(idsOf))) expect(isTextKey(`opt_${id}`), id).toBe(true);
    writeOptions(ds('black'), { zoom_level: '3' });
    expect(file('ssrecomp.cfg').trim().split('\n').sort()).toEqual(['zoom=1', 'zoom_level=3']);
  });

  it('nos jogos de Game Boy, guarda os cheats um por linha, sem os que não existem em Kanto', () => {
    const [yellow, gold] = ['yellow', 'gold'].map(gameId => ({ ...emerald(), gameId }));
    writeCheats(yellow, ['walls', 'money', 'shiny']);
    writeCheats(gold, ['shiny']);
    expect(file('cheats/yellow-on.txt')).toBe('walls\nmoney\n');
    expect(file('cheats/gold-on.txt')).toBe('shiny\n');
    expect(readCheats(yellow).find((cheat: { id: string }) => cheat.id === 'walls')).toEqual({ id: 'walls', buttons: 'B', on: true });
  });

  it('traz o volume do FullDex uma vez e deixa o dele no máximo', () => {
    writeFileSync(path.join(root, 'settings.cfg'), 'volume=50\n');
    expect(readVolume(emerald())).toBe(50);
    expect(file('settings.cfg')).toBe('volume=100\n');
    writeVolume(emerald(), 30);
    expect(readVolume(emerald())).toBe(30);
  });
});
