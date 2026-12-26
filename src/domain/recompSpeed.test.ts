import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const recomp = require('../../electron/recomp.cjs');
const { generatorEnv } = require('../../electron/generator.cjs');
const systemOs = require('node:os');
const GAME = 'legends-za';
const CHOSEN = 'fps60 = 0\nfps60_lock = 0\nresolution = 1x\nvideo_recommended = done\n';

let root: string;
let settings: string;
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'switch-'));
  settings = recomp.settingsFile(root, GAME);
  mkdirSync(path.join(path.dirname(settings), 'cache'), { recursive: true });
  writeFileSync(settings, CHOSEN);
});
afterEach(() => { vi.restoreAllMocks(); rmSync(root, { recursive: true, force: true }); });

describe('Legends: Z-A a 60 fps', () => {
  it('troca a escolha do motor uma única vez', () => {
    recomp.smoother(root, GAME, 16);
    expect(readFileSync(settings, 'utf8')).toBe('fps60 = 1\nfps60_lock = 1\nresolution = 1x\nvideo_recommended = done\n');
    writeFileSync(settings, CHOSEN); // a pessoa voltou para 30
    recomp.smoother(root, GAME, 16);
    expect(readFileSync(settings, 'utf8')).toBe(CHOSEN);
  });
  it('não mexe num PC fraco, e espera o motor escolher', () => {
    writeFileSync(settings, CHOSEN.replace('done', 'auto'));
    recomp.smoother(root, GAME, 16);
    expect(readFileSync(settings, 'utf8')).toContain('fps60 = 0');
    writeFileSync(settings, CHOSEN.replace('1x', '75%'));
    recomp.smoother(root, GAME, 16);
    expect(readFileSync(settings, 'utf8')).toContain('fps60 = 0');
  });
});

describe('efeitos de vídeo de Legends: Z-A', () => {
  const tag = (value: string) => writeFileSync(path.join(path.dirname(settings), 'cache', 'vk_pipelines.bin.tag'), value);
  it('só pula o preparo com o cache desta placa pronto e pouca memória', () => {
    const memory = vi.spyOn(systemOs, 'totalmem').mockReturnValue(16 * 1024 ** 3);
    tag('placa A');
    expect(recomp.shaders.env(root, GAME)).toEqual({});
    recomp.shaders.note(root, GAME, 'o jogo fechou no meio do preparo');
    expect(recomp.shaders.env(root, GAME)).toEqual({});
    recomp.shaders.note(root, GAME, '[vk] prepared shaders let go (16172 MB RAM, under 24 GB)');
    expect(recomp.shaders.env(root, GAME)).toEqual({ LARECOMP_SHADER_PREP: '0' });
    memory.mockReturnValue(32 * 1024 ** 3); // o motor guarda na memória o que preparou
    expect(recomp.shaders.env(root, GAME)).toEqual({});
    memory.mockReturnValue(16 * 1024 ** 3);
    tag('placa B');
    expect(recomp.shaders.env(root, GAME)).toEqual({});
  });
});

it('o acelerador reconhece os dois formatos de motor', () => {
  const engine = (...files: string[]) => {
    const folder = mkdtempSync(path.join(root, 'motor-'));
    for (const file of files) { mkdirSync(path.dirname(path.join(folder, file)), { recursive: true }); writeFileSync(path.join(folder, file), ''); }
    return folder;
  };
  const [program, loose] = [engine('lasgen/lasgen.exe'), engine('gen/gen.py', 'python/python312.dll')];
  expect(generatorEnv(program).GERADOR_PASTA).toBe(path.join(program, 'lasgen'));
  expect(generatorEnv(loose).GERADOR_PASTA).toBe(loose);
  expect(generatorEnv(engine('outro.exe'))).toEqual({});
  expect(existsSync(generatorEnv(loose).LARECOMP_GEN)).toBe(true);
});
