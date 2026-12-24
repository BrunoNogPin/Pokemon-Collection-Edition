import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Testa o processo principal (CommonJS) com ROMs falsas: só o cabeçalho importa.
const require = createRequire(import.meta.url);
const { identifyHeader } = require('../../electron/roms.cjs');
const { engineFor, planLaunch } = require('../../electron/launch.cjs');
const { mergeConfig } = require('../../electron/fulldex-config.cjs');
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
    expect(identifyHeader(header(0x0c, 'IREO'), '.nds')).toBe('black-2');
    expect(identifyHeader(header(0xac, 'BPEE'), '.gba')).toBe('emerald');
    expect(identifyHeader(header(0x134, 'PM_CRYSTAL'), '.gbc')).toBe('crystal');
    expect(identifyHeader(header(0x0c, 'ZZZZ'), '.nds')).toBeNull();
  });

  it('escolhe o motor por jogo', () => {
    expect(engineFor('red')).toBe('mgba');
    expect(engineFor('black')).toBe('fulldex');
    expect(engineFor('diamond')).toBe('melonds');
    expect(engineFor('x')).toBe('azahar');
  });

  it('pede a instalação do motor que falta', () => {
    const plan = planLaunch(root, { gameId: 'black', paths: {} });
    expect(plan.error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'fulldex' });
  });

  it('monta a execução com a ROM inteira e o save na pasta saves', () => {
    const exe = fakeEngine('fulldex', 'Pokemon Fulldex.exe');
    const plan = planLaunch(root, { gameId: 'black', paths: { savesDir: 'saves' }, fullscreen: true });
    expect(plan.executable).toBe(exe);
    expect(plan.args).toEqual([
      path.join(root, 'Roms', 'Pokemon - Black Version.nds'),
      '--save', path.join(root, 'saves', 'black.sav'), '--fullscreen',
    ]);
  });

  it('abre jogos de Game Boy, inclusive com o emulador escolhido no campo GBA', () => {
    const exe = path.join(root, 'meu emulador.exe');
    writeFileSync(exe, '');
    const plan = planLaunch(root, { gameId: 'red', paths: { emulators: { gba: exe } } });
    expect(plan.ok).toBe(true);
    expect(plan.executable).toBe(exe);
  });

  it('abre Emerald, FireRed e LeafGreen direto no FullDex', () => {
    expect(engineFor('emerald')).toBe('fulldex');
    expect(engineFor('ruby')).toBe('mgba');
    fakeEngine('fulldex', 'Pokemon Fulldex.exe');
    const rom = path.join(root, 'Roms', 'esmeralda.gba');
    writeFileSync(rom, header(0xac, 'BPEE'));
    const plan = planLaunch(root, { gameId: 'emerald', paths: {}, fullscreen: true });
    expect(plan.args).toEqual(['--rom', rom]);
  });

  it('desliga os extras do FullDex sem perder as outras opções', () => {
    const merged = mergeConfig('volume=80\nparty_hud=1\nextra=0\nextra=0\n');
    expect(merged).toContain('volume=80\n');
    expect(merged).toContain('party_hud=1\n');
    expect(merged).toContain('start_button=menu\n');
    expect(merged.match(/^extra=/gm)).toHaveLength(1);
  });

  it('só lê músicas de dentro da pasta music', () => {
    mkdirSync(path.join(root, 'music'));
    writeFileSync(path.join(root, 'music', 'tema.mp3'), 'x');
    expect(readMusic(root, 'tema.mp3')).not.toBeNull();
    expect(readMusic(root, '../Roms/vermelho.gb')).toBeNull();
  });

  it('avisa sobre ROM ausente, Switch e jogo desconhecido', () => {
    expect(planLaunch(root, { gameId: 'white', paths: {} }).error.code).toBe('ROM_MISSING');
    expect(planLaunch(root, { gameId: 'sword', paths: {} }).error.code).toBe('UNSUPPORTED');
    expect(planLaunch(root, { gameId: '../x', paths: {} }).error.code).toBe('UNKNOWN_GAME');
  });
});
