import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const converted = require('../../electron/converted.cjs');
const recomp = require('../../electron/recomp.cjs');
const { planLaunch } = require('../../electron/launch.cjs');

const SIZE = 979108;
let root: string;
let profile: string;
let save: string;
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'convertido-'));
  profile = path.join(root, 'perfil');
  save = path.join(root, 'saves', 'brilliant-diamond.sav');
  mkdirSync(path.dirname(save));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const put = (file: string, letter: string, minute: number, size = SIZE) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, Buffer.alloc(size, letter));
  utimesSync(file, minute * 60, minute * 60);
};
const letterOf = (file: string) => readFileSync(file).toString('latin1', 0, 1);

it('o save da pessoa chega ao jogo, e o do jogo volta depois de jogar', () => {
  put(save, 'a', 1);
  converted.exchange('brilliant-diamond', save, profile);
  const inner = converted.innerSave('brilliant-diamond', profile);
  expect(letterOf(inner)).toBe('a');
  put(inner, 'b', 9e7); // jogou
  converted.exchange('brilliant-diamond', save, profile);
  expect(letterOf(save)).toBe('b');
});

it('um save que já estava na pasta do jogo é guardado antes de ser trocado', () => {
  const inner = converted.innerSave('brilliant-diamond', profile);
  put(inner, 'x', 1);
  put(save, 'a', 2);
  converted.exchange('brilliant-diamond', save, profile);
  expect(letterOf(inner)).toBe('a');
  const kept = readdirSync(path.join(root, 'saves', 'backups', 'launcher'));
  expect(kept).toHaveLength(1);
  expect(letterOf(path.join(root, 'saves', 'backups', 'launcher', kept[0]))).toBe('x');
  expect(readdirSync(path.join(root, 'saves')).sort()).toEqual(['backups', 'brilliant-diamond.sav']);
});

it('um save pela metade não substitui o da pessoa', () => {
  put(save, 'a', 1);
  put(converted.innerSave('brilliant-diamond', profile), 'x', 9e7, 100);
  converted.exchange('brilliant-diamond', save, profile);
  expect(letterOf(save)).toBe('a');
});

it('o andamento da conversão só sobe', () => {
  const lines = ['bundles: 0/13651', 'bundles: 13651/13651', 'player files: 1/3', 'player files: 3/3', 'audio and movies: 0/1', 'audio and movies: 1/1'];
  const values: number[] = lines.map(converted.convertPercent);
  expect(values).toEqual([...values].sort((a, b) => a - b));
  expect(values.at(-1)).toBe(100);
  expect(converted.convertPercent('dump: D:/jogo')).toBeNull();
});

it('Brilliant Diamond: instala, prepara e abre pelo launcher; a marca some com a pasta do motor', () => {
  const rom = path.join(root, 'Roms', 'bd');
  mkdirSync(path.join(rom, 'exefs'), { recursive: true });
  const main = Buffer.alloc(0x200);
  Buffer.from('94ceae325c205c4b', 'hex').copy(main, 0x40);
  writeFileSync(path.join(rom, 'exefs', 'main'), main);
  const plan = () => planLaunch(root, { gameId: 'brilliant-diamond', paths: {} });
  expect(plan().error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'udpre' });
  const engine = path.join(root, 'engines', 'udpre');
  mkdirSync(engine, { recursive: true });
  writeFileSync(path.join(engine, 'uDPRE.exe'), '');
  writeFileSync(path.join(engine, '.installed'), '');
  expect(plan().error.code).toBe('NEEDS_PREPARE');
  writeFileSync(path.join(engine, '.launcher-ready'), JSON.stringify({ engine: 'v0.5.15', source: 'pasta 512' }));
  expect(recomp.isPrepared(root, 'brilliant-diamond', rom)).toBe(true);
  expect(plan()).toMatchObject({ ok: true, recomp: true, save });
});

it('o estilo do controle vai para as opções do jogo, sem desfazer uma troca da pessoa', () => {
  const pads = (text: string) => text.split('\n').filter(line => line.startsWith('pad.'));
  const standard = converted.applyPadLayout('# teclas\nfps=0\n', 'standard');
  expect(standard).toMatch(/^# teclas\nfps=0\n/);
  expect(pads(standard)).toEqual(['pad.A=A', 'pad.B=B', 'pad.X=X', 'pad.Y=Y']);
  expect(pads(converted.applyPadLayout(standard, 'nintendo'))).toEqual(['pad.A=B', 'pad.B=A', 'pad.X=Y', 'pad.Y=X']);
  const own = 'pad.A=RB\npad.B=B\n';
  expect(converted.applyPadLayout(own, 'standard')).toBe(own);
});

it('abre fora da rede, a não ser que a pessoa a tenha ligado', () => {
  expect(converted.withoutNetwork('# LAN play: lan = 1 | 0\nfps=0\n')).toBe('# LAN play: lan = 1 | 0\nfps=0\nlan=0\nworld=0\n');
  expect(converted.withoutNetwork('')).toBe('lan=0\nworld=0\n');
  expect(converted.withoutNetwork('lan=1\nworld=1\n')).toBe('lan=1\nworld=1\n');
});
