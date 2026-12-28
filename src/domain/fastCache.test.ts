// @vitest-environment node
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const { moveCache, repairCache } = createRequire(import.meta.url)('../../electron/fast-cache.cjs');
const faster = async () => true;
let root: string; let cache: string; let target: string;
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'cache-'));
  cache = path.join(root, 'hd', 'cache');
  target = path.join(root, 'ssd', 'legends-za');
  mkdirSync(path.join(cache, 'spirv'), { recursive: true });
  writeFileSync(path.join(cache, 'spirv', 'a.bin'), 'shader');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('cache no disco rápido', () => {
  it('muda a pasta e deixa um atalho: o jogo lê e grava pelo mesmo caminho', async () => {
    expect(await moveCache(cache, target, () => true, faster, 0)).toBe(true);
    expect(lstatSync(cache).isSymbolicLink()).toBe(true);
    expect(readFileSync(path.join(cache, 'spirv', 'a.bin'), 'utf8')).toBe('shader');
    writeFileSync(path.join(cache, 'novo.bin'), 'x');
    expect(existsSync(path.join(target, 'novo.bin'))).toBe(true);
    expect(existsSync(`${cache}.antigo`)).toBe(false);
    expect(await moveCache(cache, target, () => true, faster, 0)).toBe(false);
  });
  it('não mexe em nada se um jogo abriu no meio, ou se o outro disco não é mais rápido', async () => {
    expect(await moveCache(cache, target, () => false, faster)).toBe(false);
    expect(await moveCache(cache, target)).toBe(false);
    expect(lstatSync(cache).isSymbolicLink()).toBe(false);
    expect(readFileSync(path.join(cache, 'spirv', 'a.bin'), 'utf8')).toBe('shader');
    expect(existsSync(target) || existsSync(`${target}.novo`)).toBe(false);
  });
  it('refaz a pasta de destino que sumiu', async () => {
    await moveCache(cache, target, () => true, faster, 0);
    rmSync(target, { recursive: true });
    repairCache(cache);
    writeFileSync(path.join(cache, 'b.bin'), 'x');
    expect(existsSync(path.join(target, 'b.bin'))).toBe(true);
  });
});
