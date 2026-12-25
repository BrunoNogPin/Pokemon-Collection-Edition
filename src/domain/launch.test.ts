import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Testa o processo principal (CommonJS) com ROMs falsas: só o cabeçalho importa.
const require = createRequire(import.meta.url);
const { identifyHeader } = require('../../electron/roms.cjs');
const { engineFor, gameIds, planLaunch } = require('../../electron/launch.cjs');
const { canResume, recordClose, recordOpen } = require('../../electron/resume.cjs');
const { applyGbaSettings, applyPlugAndPlay, mergeConfig } = require('../../electron/fulldex-config.cjs');
const { backupSave, readSave, writeSave } = require('../../electron/saves.cjs');
const { readMusic } = require('../../electron/music.cjs');

function header(offset: number, value: string) {
  const data = Buffer.alloc(0x200);
  data.write(value, offset, 'latin1');
  return data;
}

let root = '';
beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'launcher com espaço '));
  mkdirSync(path.join(root, 'Roms'));
  writeFileSync(path.join(root, 'Roms', 'Pokemon - Black Version.nds'), header(0x0c, 'IRBO'));
  writeFileSync(path.join(root, 'Roms', 'vermelho.gb'), header(0x134, 'POKEMON RED'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

function fakeEngine(id: string, exe: string) {
  const dir = path.join(root, 'engines', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, exe), '');
  writeFileSync(path.join(dir, '.installed'), '');
  return path.join(dir, exe);
}

describe('abertura de jogos', () => {
  it('reconhece jogos pelo cabeçalho', () => {
    expect(identifyHeader(header(0x0c, 'IREO'), '.nds')).toBe('black2');
    expect(identifyHeader(header(0xac, 'BPEE'), '.gba')).toBe('emerald');
    expect(identifyHeader(header(0x134, 'PM_CRYSTAL'), '.gbc')).toBe('crystal');
    const ultraMoon = header(0x100, 'NCSD');
    ultraMoon.writeUInt32LE(0x1b5100, 0x108);
    expect(identifyHeader(ultraMoon, '.3ds')).toBe('ultra-moon');
    expect(identifyHeader(header(0x0c, 'ZZZZ'), '.nds')).toBeNull();
  });

  it('escolhe o motor por jogo', () => {
    expect(engineFor('red')).toBe('mgba');
    expect(engineFor('black')).toBe('fulldex');
    expect(engineFor('diamond')).toBe('fulldex');
    expect(engineFor('x')).toBe('fulldex');
    expect(engineFor('sun')).toBe('azahar');
  });

  it('pede a instalação do motor que falta', () => {
    const plan = planLaunch(root, { gameId: 'black', paths: {} });
    expect(plan.error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'fulldex' });
  });

  it('monta a execução com a ROM inteira e o save na pasta saves', () => {
    const exe = fakeEngine('fulldex', 'Pokemon Fulldex.exe');
    const funcs = path.join(path.dirname(exe), 'data', 'funcs');
    mkdirSync(funcs, { recursive: true });
    writeFileSync(path.join(funcs, 'IRBO.txt'), '');
    const plan = planLaunch(root, { gameId: 'black', paths: { savesDir: 'saves' }, fullscreen: true });
    expect(plan.executable).toBe(exe);
    expect(plan.args).toEqual([
      path.join(root, 'Roms', 'Pokemon - Black Version.nds'),
      '--save', path.join(root, 'saves', 'black.sav'), '--jit', '--funcs', path.join(funcs, 'IRBO.txt'), '--fullscreen',
    ]);
  });

  it('abre jogos de Game Boy, inclusive com o emulador escolhido no campo GBA', () => {
    const exe = path.join(root, 'meu emulador.exe');
    writeFileSync(exe, '');
    const plan = planLaunch(root, { gameId: 'red', paths: { emulators: { gba: exe } } });
    expect(plan.ok).toBe(true);
    expect(plan.executable).toBe(exe);
  });

  it('roda jogos de GB no próprio launcher, com o save de sempre', () => {
    const core = path.join(root, 'node_modules', '@thenick775', 'mgba-wasm', 'dist');
    mkdirSync(core, { recursive: true });
    writeFileSync(path.join(core, 'mgba.wrapper.js'), '');
    const plan = planLaunch(root, { gameId: 'red', paths: {} });
    expect(plan).toMatchObject({ ok: true, builtin: true, save: path.join(root, 'saves', 'vermelho.sav') });
    // Save importado antes de o jogo ser escolhido (nome pelo id) continua valendo.
    mkdirSync(path.join(root, 'saves'), { recursive: true });
    writeFileSync(path.join(root, 'saves', 'red.sav'), 'x');
    expect(planLaunch(root, { gameId: 'red', paths: {} }).save).toBe(path.join(root, 'saves', 'red.sav'));
    rmSync(path.join(root, 'saves', 'red.sav'));
  });

  it('grava o save sem aceitar dados vazios e guarda o anterior', () => {
    const file = path.join(root, 'jogo.sav');
    expect(writeSave(file, new Uint8Array([1, 2]))).toBe(true);
    backupSave(file);
    expect(writeSave(file, new Uint8Array([3]))).toBe(true);
    expect(writeSave(file, new Uint8Array())).toBe(false);
    expect([...readSave(file)]).toEqual([3]);
    expect([...readSave(path.join(root, 'backups', 'jogo.anterior.sav'))]).toEqual([1, 2]);
  });

  it('abre Emerald, FireRed e LeafGreen direto no FullDex', () => {
    expect(engineFor('emerald')).toBe('fulldex');
    expect(engineFor('ruby')).toBe('fulldex');
    fakeEngine('fulldex', 'Pokemon Fulldex.exe');
    const rom = path.join(root, 'Roms', 'esmeralda.gba');
    writeFileSync(rom, header(0xac, 'BPEE'));
    const plan = planLaunch(root, { gameId: 'emerald', paths: {}, fullscreen: true });
    expect(plan.args).toEqual(['--rom', rom]);
  });

  it('desliga os extras do FullDex sem perder as outras opções', () => {
    const merged = mergeConfig('volume=80\nparty_hud=1\nextra=0\nextra=0\n');
    expect(merged).toContain('volume=80\n');
    expect(merged).toContain('party_hud=0\n');
    expect(merged).toContain('start_button=menu\n');
    expect(merged.match(/^extra=/gm)).toHaveLength(1);
  });

  it('põe os menus do FullDex no idioma do launcher', () => {
    const file = path.join(root, 'ssrecomp.cfg');
    writeFileSync(file, 'list_lang=en\n');
    applyPlugAndPlay(root, 'pt-BR');
    expect(readFileSync(file, 'utf8')).toContain('list_lang=pt\n');
    applyPlugAndPlay(root, 'ja');
    expect(readFileSync(file, 'utf8')).toContain('list_lang=ja\n');
  });

  it('passa a pasta de saves e a tela cheia aos jogos de GBA do FullDex', () => {
    applyGbaSettings(root, 'C:\\saves', true);
    expect(readFileSync(path.join(root, 'settings.cfg'), 'utf8')).toBe('saves_folder=C:\\saves\nfullscreen=1\nauto_resume=0\n');
    applyGbaSettings(root, 'C:\\saves', true, { keep: true, resume: true });
    expect(readFileSync(path.join(root, 'settings.cfg'), 'utf8')).toContain('auto_resume=1\nauto_state=1\n');
  });

  it('só retoma o jogo se o save continuar igual ao do fechamento', () => {
    const save = path.join(root, 'yellow.sav');
    writeFileSync(save, 'um');
    expect(canResume(root, 'yellow', save)).toBe(false);
    recordClose(root, 'yellow', save, true);
    expect(canResume(root, 'yellow', save)).toBe(true);
    writeFileSync(save, 'outro');
    expect(canResume(root, 'yellow', save)).toBe(false);
    recordClose(root, 'yellow', save, false);
    expect(canResume(root, 'yellow', save)).toBe(false);
  });

  it('reconhece o estado de um jogo que fechou depois do launcher', () => {
    const save = path.join(root, 'black.sav');
    const state = path.join(root, 'black.sav.state.auto-56f0-26');
    const at = (file: string, seconds: number) => { writeFileSync(file, 'x'); utimesSync(file, new Date(), new Date(Date.now() + seconds * 1000)); };
    at(state, -60);
    at(save, -30);
    recordOpen(root, 'black');
    expect(canResume(root, 'black', save, root)).toBe(false); // estado de antes desta partida
    at(save, 10);
    at(state, 20);
    expect(canResume(root, 'black', save, root)).toBe(true);
    at(save, 30); // o Bank mexeu no save depois
    expect(canResume(root, 'black', save, root)).toBe(false);
    at(state, 40);
    recordClose(root, 'black', save, false);
    expect(canResume(root, 'black', save, root)).toBe(false);
  });

  it('identifica todos os jogos com ids que existem no catálogo', () => {
    const source = readFileSync(path.resolve('electron/roms.cjs'), 'utf8');
    const ids = [...source.slice(0, source.indexOf('ROM_EXTENSIONS')).matchAll(/[:,] '([a-z0-9-]+)'/g)].map(match => match[1]);
    expect(ids.length).toBeGreaterThan(25);
    expect(ids.filter(id => !gameIds.includes(id))).toEqual([]);
  });

  it('só lê músicas de dentro da pasta music', () => {
    mkdirSync(path.join(root, 'music'));
    writeFileSync(path.join(root, 'music', 'tema.mp3'), 'x');
    expect(readMusic(root, 'tema.mp3')).not.toBeNull();
    expect(readMusic(root, '../Roms/vermelho.gb')).toBeNull();
  });

  it('abre jogos de Switch só com o emulador e o arquivo que a pessoa escolheu', () => {
    const rom = path.join(root, 'meu jogo.xci');
    const emulator = path.join(root, 'emulador.exe');
    writeFileSync(rom, 'x');
    writeFileSync(emulator, '');
    const paths = { roms: { sword: rom } };
    expect(planLaunch(root, { gameId: 'sword', paths }).error.code).toBe('EMULATOR_MISSING');
    expect(planLaunch(root, { gameId: 'sword', paths: { ...paths, emulators: { switch: emulator } } })).toMatchObject({ ok: true, engine: 'emulador', args: [rom] });
    // Um arquivo de Switch não serve para um jogo de outro console, nem o contrário.
    expect(planLaunch(root, { gameId: 'white', paths: { roms: { white: rom } } }).error.code).toBe('ROM_MISSING');
  });

  it('avisa sobre ROM ausente, Switch e jogo desconhecido', () => {
    expect(planLaunch(root, { gameId: 'white', paths: {} }).error.code).toBe('ROM_MISSING');
    expect(planLaunch(root, { gameId: 'sword', paths: {} }).error.code).toBe('ROM_MISSING');
    expect(planLaunch(root, { gameId: '../x', paths: {} }).error.code).toBe('UNKNOWN_GAME');
  });
});
