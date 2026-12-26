import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isTextKey } from './i18n';

const require = createRequire(import.meta.url);
const { OPTIONS, setOptions, readOptions, writeOptions, readVolume, writeVolume } = require('../../electron/recomp-options.cjs');
const { SHIMS, sourceHash, installShim } = require('../../electron/shim.cjs');
interface Option { id: string; page: string; values: string[]; labels: string[]; note?: string; fallback?: string; value: string }

let root: string;
let settings: string;
beforeEach(() => { root = mkdtempSync(path.join(os.tmpdir(), 'switch-')); settings = path.join(root, 'larecomp.ini'); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const find = (engine: string, id: string): Option => readOptions({ engine, settings }).find((option: Option) => option.id === id);

describe('configurações dos jogos de Switch', () => {
  it.each(Object.entries(OPTIONS as Record<string, Option[]>))('%s: toda opção tem nome, valores e textos', (_engine, options) => {
    expect(new Set(options.map(option => option.id)).size).toBe(options.length);
    for (const option of options) {
      expect(isTextKey(`sw_${option.id}`), option.id).toBe(true);
      expect(option.labels.length, option.id).toBe(option.values.length);
      expect(option.fallback === undefined || option.values.includes(option.fallback), option.id).toBe(true);
      if (option.note) expect(isTextKey(option.note), option.id).toBe(true);
      for (const label of option.labels) if (/^(lvl_|opt)/.test(label)) expect(isTextKey(label), label).toBe(true);
    }
  });

  it('muda só a opção pedida', () => {
    expect(setOptions('aspect = original\nfullscreen = 0\nvolume = 0.50\n', { fullscreen: 1 })).toBe('aspect = original\nfullscreen = 1\nvolume = 0.50\n');
    expect(setOptions('', { fullscreen: 0 })).toBe('fullscreen = 0\n');
    writeFileSync(settings, 'resolution = 1x\nshadow_resolution = 2\nbind_pad_a = south\n');
    writeOptions({ engine: 'zarecomp', settings }, { resolution: '2x', shadow_resolution: '9', inexistente: '1' });
    expect(readFileSync(settings, 'utf8')).toBe('resolution = 2x\nshadow_resolution = 2\nbind_pad_a = south\n');
  });

  it('reconhece o mesmo número escrito de outro jeito e mostra um valor que não oferece', () => {
    writeFileSync(settings, 'mouse_sens = 1.000\r\ntemporal_aa = dlaa\r\nresolution = 50%\r\n');
    expect(find('zarecomp', 'mouse_sens').value).toBe('1.00');
    expect(find('zarecomp', 'resolution').value).toBe('50%');
    expect(find('zarecomp', 'temporal_aa')).toMatchObject({ value: 'dlaa', values: ['game', 'fsr2', 'fsr3', 'dlaa'] });
  });

  it('leva o detalhe do mundo a todas as partes de Scarlet e Violet', () => {
    writeOptions({ engine: 'pokev', settings }, { world_detail: '3' });
    expect(readFileSync(settings, 'utf8').match(/^world_detail_\w+ = 3$/gm)).toHaveLength(5);
  });

  it('usa o volume de 0 a 100', () => {
    expect(readVolume({ settings })).toBe(100);
    writeVolume({ settings }, 40);
    expect(readFileSync(settings, 'utf8')).toBe('volume = 0.40\n');
    expect(readVolume({ settings })).toBe(40);
  });
});

describe('pontes com os jogos', () => {
  it('as DLLs prontas são do código atual (senão, node scripts/build-shim.mjs)', () => {
    expect(readFileSync('electron/shim/source.txt', 'utf8').trim()).toBe(sourceHash());
  });

  it('guarda a original e reconhece quando o motor foi atualizado', () => {
    const { dll, kept } = SHIMS.sdl3;
    const read = (name: string) => readFileSync(path.join(root, name));
    writeFileSync(path.join(root, dll), 'original 1');
    expect(installShim('sdl3', root)).toBe(true);
    expect(installShim('sdl3', root)).toBe(true);
    expect(String(read(kept))).toBe('original 1');
    expect(read(dll).equals(readFileSync(path.join('electron/shim', dll)))).toBe(true);
    writeFileSync(path.join(root, dll), 'original 2');
    expect(installShim('sdl3', root)).toBe(true);
    expect(String(read(kept))).toBe('original 2');
  });
});
