import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { deflateSync, zstdCompressSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Testa o processo principal (CommonJS) com ROMs falsas: só o cabeçalho importa.
const require = createRequire(import.meta.url);
const { identifyHeader, switchGamesIn } = require('../../electron/roms.cjs');
const { extract } = require('../../electron/nup.cjs');
const { engineFor, fileProblem, gameIds, planLaunch, unprepared } = require('../../electron/launch.cjs');
const { canResume, recordClose, recordOpen } = require('../../electron/resume.cjs');
const { readPoint, sharePoints } = require('../../electron/gb-points.cjs');
const { FULLDEX_FORK, WIDE_ROMS, isGameBoySave } = require('../../electron/forks.cjs');
const { applyGbaSettings, applyPlugAndPlay, mergeConfig } = require('../../electron/fulldex-config.cjs');
const recomp = require('../../electron/recomp.cjs');
const { prepareGame } = require('../../electron/prepare.cjs');
const { backupSave, readSave, syncSave, writeSave } = require('../../electron/saves.cjs');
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
    expect(engineFor('sun')).toBe('fulldex');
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
      '--save', path.join(root, 'saves', 'black.sav'), '--jit', '--funcs', path.join(funcs, 'IRBO.txt'),
    ]);
    // Com o nosso FullDex ao lado, é ele que abre, do mesmo jeito.
    const ours = path.join(path.dirname(exe), FULLDEX_FORK);
    writeFileSync(ours, '');
    expect(planLaunch(root, { gameId: 'black', paths: { savesDir: 'saves' }, fullscreen: true })).toMatchObject({ executable: ours, args: plan.args });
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
    // Com o nosso FullDex ao lado, é ele que abre, do mesmo jeito.
    const ours = path.join(path.dirname(plan.executable), FULLDEX_FORK);
    writeFileSync(ours, '');
    expect(planLaunch(root, { gameId: 'emerald', paths: {}, fullscreen: true })).toMatchObject({ gba: true, executable: ours, args: plan.args });
    rmSync(ours);
  });

  it('abre o Game Boy em tela larga só quando a pessoa pede e a cópia é das conhecidas', () => {
    const rom = path.join(root, 'Roms', 'vermelho.gb');
    const open = (wideGameBoy: boolean) => planLaunch(root, { gameId: 'red', paths: {}, wideGameBoy });
    const folder = path.dirname(fakeEngine('fulldex', 'Pokemon Fulldex.exe'));
    expect(open(true).builtin).toBe(true); // sem o nosso programa
    writeFileSync(path.join(folder, FULLDEX_FORK), '');
    expect(open(true).builtin).toBe(true); // cópia desconhecida
    utimesSync(rom, new Date(), new Date(Date.now() - 60_000)); // a resposta de uma ROM fica guardada até ela mudar
    WIDE_ROMS[createHash('sha1').update(readFileSync(rom)).digest('hex')] = 'red';
    expect(open(false).builtin).toBe(true);
    expect(open(true)).toMatchObject({ ok: true, engineId: 'fulldex', gba: true, executable: path.join(folder, FULLDEX_FORK), args: ['--rom', rom], save: path.join(root, 'saves', 'vermelho.sav'), live: path.join(folder, 'gb-saves', 'red.sav') });
  });

  it('leva o ponto mais novo de um modo do Game Boy para o outro', () => {
    const rom = path.join(root, 'Roms', 'vermelho.gb');
    const save = path.join(root, 'saves', 'ponto.sav');
    const folder = path.join(root, 'engines', 'fulldex', 'pokemon-ds-wide');
    const states = path.join(folder, 'states');
    mkdirSync(states, { recursive: true });
    mkdirSync(path.dirname(save), { recursive: true });
    const state = (mark: number, model: number) => { const data = Buffer.alloc(0x11800, mark); data.writeUInt32LE(0x400003, 0); data[8] = model; return data; };
    const chunk = (name: string, data: Buffer) => { const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(name, 4, 'latin1'); return Buffer.concat([head, data, Buffer.alloc(4)]); };
    const picture = (data: Buffer) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', Buffer.alloc(13)), chunk('gbAs', deflateSync(data)), chunk('IEND', Buffer.alloc(0))]);
    const put = (file: string, data: Buffer, age: number) => { writeFileSync(file, data); utimesSync(file, new Date(), new Date(Date.now() - age * 1000)); };
    const share = (wide: boolean) => sharePoints({ gameId: 'red', rom, save, folder, wide, resume: true });
    const [point, manual, automatic] = [save.replace('.sav', '.resume'), save.replace('.sav', '.state'), path.join(states, 'red.ss.auto-1-2')];
    put(point, picture(state(1, 0x20)), 50);
    put(manual, picture(state(2, 0x20)), 50);
    expect(share(true)).toBe(path.join(states, 'red.point'));
    expect(readFileSync(path.join(states, 'red.point'))).toEqual(state(1, 0x80));
    expect(readFileSync(path.join(states, 'red.ss'))).toEqual(state(2, 0x80));
    put(automatic, state(3, 0x80), 20);
    writeFileSync(`${automatic}.save`, 'marca');
    expect(share(true)).toBeNull(); // o da tela larga é o mais novo
    share(false);
    // Volta como Super Game Boy, dentro de uma imagem, com a moldura e as cores que estavam no ponto anterior.
    const back = state(3, 0x20).fill(1, 0xd4, 0xf4).fill(1, 0xc780);
    expect(readFileSync(point).toString('latin1', 1, 4)).toBe('PNG');
    expect([readPoint(readFileSync(point)), readPoint(readFileSync(manual))]).toEqual([back, state(2, 0x20)]);
    put(automatic, Buffer.from('cortado'), 0);
    share(false);
    expect(readPoint(readFileSync(point))).toEqual(back);
    for (const file of [point, `${point}.previous`, manual, automatic, `${automatic}.save`]) rmSync(file, { force: true });
  });

  it('reconhece um save de Game Boy, com ou sem relógio', () => {
    const save = (size: number, value = 1) => Buffer.alloc(size, value);
    expect([save(32768), save(32816), save(8192), save(131072), save(32768, 0), save(32768, 0xff)].map(isGameBoySave)).toEqual([true, true, false, false, false, false]);
  });

  it('desliga os extras do FullDex sem perder as outras opções', () => {
    const merged = mergeConfig('volume=80\nparty_hud=1\nstart_button=start\nextra=0\nextra=0\n');
    expect(merged).toContain('volume=80\n');
    expect(merged).toContain('party_hud=1\n');
    expect(merged).toContain('start_button=menu\n');
    expect(merged.match(/^extra=/gm)).toHaveLength(1);
    expect(mergeConfig('a=1\nb=2\n', { a: undefined })).toBe('b=2\n');
  });

  it('põe os menus do FullDex no idioma do launcher', () => {
    const file = path.join(root, 'ssrecomp.cfg');
    writeFileSync(file, 'list_lang=en\n');
    applyPlugAndPlay(root, 'pt-BR', { fullscreen: true, padLayout: 'nintendo' });
    expect(readFileSync(file, 'utf8')).toContain('list_lang=pt\n');
    expect(readFileSync(file, 'utf8')).toMatch(/party_hud=0\n[^]*fullscreen=1\nbuttons=positions\n/);
    writeFileSync(file, 'party_hud=1\n'); // ligado no menu de pausa: fica ligado
    applyPlugAndPlay(root, 'ja');
    expect(readFileSync(file, 'utf8')).toContain('party_hud=1\n');
    expect(readFileSync(file, 'utf8')).toContain('list_lang=ja\n');
  });

  it('passa a pasta de saves e a tela cheia aos jogos de GBA do FullDex', () => {
    applyGbaSettings(root, 'C:\\saves', { fullscreen: true });
    expect(readFileSync(path.join(root, 'settings.cfg'), 'utf8')).toBe('saves_folder=C:\\saves\nfullscreen=1\nbuttons=labels\nauto_resume=0\n');
    applyGbaSettings(root, 'C:\\saves', { fullscreen: true }, { keep: true, resume: true });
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
    expect(planLaunch(root, { gameId: 'shining-pearl', paths: { roms: { 'shining-pearl': rom } } }).error.code).toBe('EMULATOR_MISSING');
    const paths = { roms: { sword: rom } };
    expect(planLaunch(root, { gameId: 'sword', paths }).error.code).toBe('SWITCH_NEEDS_OPEN_COPY');
    expect(planLaunch(root, { gameId: 'sword', paths: { ...paths, emulators: { switch: emulator } } })).toMatchObject({ ok: true, engine: 'emulador', args: [rom] });
    // Um arquivo de Switch não serve para um jogo de outro console, nem o contrário.
    expect(planLaunch(root, { gameId: 'white', paths: { roms: { white: rom } } }).error.code).toBe('ROM_MISSING');
  });

  /** .nup de mentira: o cabeçalho e o índice de pacotes, sem nenhum conteúdo. */
  function nup(...titles: bigint[]) {
    const data = Buffer.alloc(0x80 + 0x30 + 0x40 * titles.length);
    data.write('NUP\x01', 0, 'latin1');
    data.writeUInt16LE(0x80, 4);
    data.writeUInt32LE(titles.length, 0x48);
    titles.forEach((title, index) => data.writeBigUInt64LE(title, 0x80 + 0x30 + 0x40 * index));
    return data;
  }

  it('Shining Pearl: a cópia aberta é reconhecida, e o aviso diz que ainda falta quem a abra', () => {
    writeFileSync(path.join(root, 'Roms', 'sp.nup'), nup(0x010018e011d92000n));
    expect(planLaunch(root, { gameId: 'shining-pearl', paths: {} }).error.code).toBe('SWITCH_NOT_YET');
  });

  it('reconhece cópias abertas de Switch: .nup e pasta extraída', () => {
    const file = path.join(root, 'Roms', 'jogo.nup');
    writeFileSync(file, nup(0x0100a3d008c5c800n, 0x0100a3d008c5d001n)); // atualização e DLC de Scarlet
    expect(switchGamesIn(file)).toEqual(['scarlet']);
    const folder = path.join(root, 'Roms', 'Z-A extraído');
    mkdirSync(path.join(folder, 'exefs'), { recursive: true });
    mkdirSync(path.join(folder, 'romfs'));
    const main = Buffer.alloc(0x200);
    Buffer.from('b1f12fd919eae86a', 'hex').copy(main, 0x40);
    writeFileSync(path.join(folder, 'exefs', 'main'), main);
    expect(planLaunch(root, { gameId: 'scarlet', paths: {} }).error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'pokev' });
    expect(planLaunch(root, { gameId: 'legends-za', paths: {} }).error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'zarecomp' });
    // O emulador escolhido para os outros jogos de Switch não entra no caminho.
    const emulator = path.join(root, 'emulador.exe');
    writeFileSync(emulator, '');
    fakeEngine('pokev', 'PokeV-Recomp.exe');
    expect(planLaunch(root, { gameId: 'scarlet', paths: { emulators: { switch: emulator } } }).error.code).toBe('NEEDS_PREPARE');
    // Arquivo de outro jogo ou protegido: pede o certo antes de gastar meia hora preparando.
    expect(planLaunch(root, { gameId: 'violet', paths: { roms: { violet: file } } }).error.code).toBe('OTHER_GAME_FILE');
    const locked = path.join(root, 'violet.nsp');
    writeFileSync(locked, 'x');
    expect(planLaunch(root, { gameId: 'violet', paths: { roms: { violet: locked } } }).error.code).toBe('SWITCH_NEEDS_OPEN_COPY');
    // A escolha à mão já recusa o que não serve; com emulador escolhido, o arquivo protegido continua valendo.
    expect(fileProblem('scarlet', file, {})).toBeNull();
    expect(fileProblem('violet', file, {})).toBe('OTHER_GAME_FILE');
    expect(fileProblem('violet', locked, {})).toBe('SWITCH_NEEDS_OPEN_COPY');
    expect(fileProblem('violet', locked, { emulators: { switch: emulator } })).toBeNull();
    expect(fileProblem('shining-pearl', locked, {})).toBeNull();
    expect(fileProblem('emerald', path.join(root, 'notas.txt'), {})).toBe('NOT_A_GAME_FILE');
    expect(fileProblem('emerald', path.join(root, 'Emerald.sav'), {})).toBe('SAVE_NOT_GAME');
    // O motor que falta também conta, menos com um emulador escolhido.
    expect(unprepared(root, { scarlet: file, emerald: 'e.gba' }, {})).toEqual(['scarlet']);
    const empty = path.join(root, 'sem-motores');
    expect(unprepared(empty, { emerald: 'e.gba' }, {})).toEqual(['emerald']);
    expect(unprepared(empty, { emerald: 'e.gba' }, { emulators: { gba: emulator } })).toEqual([]);
    // Preparado: abre com o save em saves/. Trocar a cópia ou o motor pede o preparo de novo.
    const data = recomp.dataFolder(root, 'scarlet');
    mkdirSync(data, { recursive: true });
    writeFileSync(path.join(data, '.launcher-ready'), JSON.stringify({ engine: 'v0.26.0', source: `arquivo ${nup(1n, 2n).length}` }));
    expect(planLaunch(root, { gameId: 'scarlet', paths: {} })).toMatchObject({ ok: true, recomp: true, save: path.join(root, 'saves', 'scarlet.sav') });
    writeFileSync(file, nup(0x0100a3d008c5c000n));
    expect(planLaunch(root, { gameId: 'scarlet', paths: {} }).error.code).toBe('NEEDS_PREPARE');
  });

  /** .nup completo, com conteúdo. Arquivos maiores vão comprimidos, como nos de verdade. */
  function fullNup(packages: { title: bigint; kind: number; files: Record<string, Buffer> }[]) {
    type Folder = { name: string; folders: Folder[]; files: [string, Buffer][] };
    const folders: Folder[] = [];
    const add = (name: string, parent?: Folder) => {
      const known = parent?.folders.find(entry => entry.name === name);
      if (known) return known;
      const entry = { name, folders: [], files: [] };
      parent?.folders.push(entry);
      folders.push(entry);
      return entry;
    };
    const roots = packages.map(entry => {
      const top = add('raiz');
      for (const [name, content] of Object.entries(entry.files)) {
        const parts = name.split('/');
        const last = parts.pop()!;
        parts.reduce((parent, part) => add(part, parent), top).files.push([last, content]);
      }
      return top;
    });
    const files = folders.flatMap(entry => entry.files);
    const children = folders.flatMap(entry => [...entry.folders.map(child => folders.indexOf(child)), ...entry.files.map(child => folders.length + files.indexOf(child))]);
    const poolAt = 0x30 + 0x40 * packages.length + 0x18 * folders.length + 0x50 * files.length + 4 * children.length;
    const names = [...folders.map(entry => entry.name), ...files.map(([name]) => name)].map(name => Buffer.from(name));
    const pool = Buffer.concat(names);
    const nameAt = names.map((_, index) => names.slice(0, index).reduce((sum, name) => sum + name.length, 0));
    const toc = Buffer.alloc(poolAt + pool.length);
    pool.copy(toc, poolAt);
    toc.writeUInt32LE(packages.length, 4);
    toc.writeBigUInt64LE(BigInt(folders.length), 8);
    toc.writeBigUInt64LE(BigInt(files.length), 0x10);
    toc.writeBigUInt64LE(BigInt(poolAt), 0x18);
    let at = 0x30;
    packages.forEach((entry, index) => {
      const child = (name: string) => { const folder = roots[index].folders.find(item => item.name === name); return folder ? folders.indexOf(folder) : 0xffffffff; };
      toc.writeBigUInt64LE(entry.title, at);
      toc.writeUInt32LE(child('exefs'), at + 0x0c);
      toc.writeUInt32LE(child('romfs'), at + 0x10);
      toc[at + 0x18] = entry.kind;
      at += 0x40;
    });
    let slot = 0;
    folders.forEach((entry, index) => {
      toc.writeUInt32LE(nameAt[index], at);
      toc.writeUInt32LE(names[index].length, at + 4);
      toc.writeUInt32LE(slot, at + 8);
      toc.writeUInt32LE(entry.folders.length + entry.files.length, at + 0x0c);
      slot += entry.folders.length + entry.files.length;
      at += 0x18;
    });
    const align = (value: number) => Math.ceil(value / 16) * 16;
    const blobAt = align(0x80 + toc.length);
    const blobs: Buffer[] = [];
    let end = blobAt;
    files.forEach(([, content], index) => {
      const packed = content.length > 1024;
      const stored = packed ? zstdCompressSync(content) : content;
      const name = folders.length + index;
      toc.writeUInt32LE(nameAt[name], at);
      toc.writeUInt32LE(names[name].length, at + 4);
      toc.writeBigUInt64LE(BigInt(content.length), at + 8);
      toc.writeBigUInt64LE(BigInt(stored.length ? end : 0), at + 0x10);
      toc.writeBigUInt64LE(BigInt(stored.length), at + 0x18);
      createHash('sha256').update(content).digest().copy(toc, at + 0x20);
      toc[at + 0x40] = packed ? 1 : 0;
      at += 0x50;
      // Sem sobra no fim: o último byte do arquivo é conteúdo.
      const padded = index < files.length - 1 ? align(stored.length) : stored.length;
      blobs.push(stored, Buffer.alloc(padded - stored.length));
      end += padded;
    });
    children.forEach(child => { toc.writeUInt32LE(child, at); at += 4; });
    const header = Buffer.alloc(blobAt);
    header.write('NUP\x01', 0, 'latin1');
    header.writeUInt16LE(0x80, 4);
    header.writeBigUInt64LE(0x80n, 8);
    header.writeBigUInt64LE(BigInt(toc.length), 0x10);
    createHash('sha256').update(toc).digest().copy(header, 0x18);
    header.writeBigUInt64LE(BigInt(end), 0x40);
    header.writeUInt32LE(packages.length, 0x48);
    toc.copy(header, 0x80);
    return Buffer.concat([header, ...blobs]);
  }

  /** Pasta extraída de mentira: só o ID de compilação e o ID do jogo. */
  function extracted(folder: string, build: string, title = 0n) {
    mkdirSync(path.join(folder, 'exefs'), { recursive: true });
    mkdirSync(path.join(folder, 'romfs'), { recursive: true });
    const main = Buffer.alloc(0x200);
    Buffer.from(build, 'hex').copy(main, 0x40);
    writeFileSync(path.join(folder, 'exefs', 'main'), main);
    const npdm = Buffer.alloc(0x200);
    npdm.writeUInt32LE(0x100, 0x70);
    npdm.writeBigUInt64LE(title, 0x110);
    writeFileSync(path.join(folder, 'exefs', 'main.npdm'), npdm);
    return folder;
  }

  it("abre Let's Go, Arceus, Sword e Shield pelo .nup ou pela pasta extraída", () => {
    const file = path.join(root, 'Roms', 'a-sword.nup');
    writeFileSync(file, nup(0x0100abf008968000n));
    const engine = { code: 'ENGINE_MISSING', engineId: 'swsh' };
    expect(planLaunch(root, { gameId: 'sword', paths: {} }).error).toMatchObject(engine);
    expect(fileProblem('sword', file, {})).toBeNull();
    rmSync(file);
    const sword = extracted(path.join(root, 'Roms', 'z-sword'), 'a3b75bcd3311385a');
    expect(planLaunch(root, { gameId: 'sword', paths: {} }).error).toMatchObject(engine);
    const eevee = extracted(path.join(root, 'eevee'), '5831ec64d6b696fd');
    const shield = extracted(path.join(root, 'shield'), '00', 0x01008db008c2c000n);
    const other = extracted(path.join(root, 'versao errada'), '00', 0x01001f5010dfa000n);
    expect([sword, eevee, shield, other].map(folder => switchGamesIn(folder))).toEqual([['sword'], ['lets-go-eevee'], ['shield'], []]);
  });

  it('extrai o .nup: a atualização por cima do jogo, a DLC à parte e cada arquivo conferido', async () => {
    const title = 0x0100abf008968000n;
    const big = Buffer.alloc(9 << 20, 'pokemon '); // acima do limite lido de uma vez
    const file = path.join(root, 'completo.nup');
    const folder = path.join(root, 'aberto');
    const base: { title: bigint; kind: number; files: Record<string, Buffer> } = { title, kind: 0, files: { 'exefs/main': Buffer.from('antigo'), 'romfs/a.bin': Buffer.from('a'), 'romfs/vazio': Buffer.alloc(0), 'romfs/sub/grande': big } };
    const packages = [base, { title: title + 0x800n, kind: 1, files: { 'exefs/main': Buffer.from('novo') } }, { title: title + 0x1001n, kind: 2, files: { 'romfs/keyfile.dat': Buffer.from('dlc') } }];
    writeFileSync(file, fullNup(packages));
    await extract(file, title, folder);
    expect(readFileSync(path.join(folder, 'exefs', 'main'), 'utf8')).toBe('novo');
    expect(readFileSync(path.join(folder, 'romfs', 'a.bin'), 'utf8')).toBe('a');
    expect(readFileSync(path.join(folder, 'romfs', 'vazio')).length).toBe(0);
    expect(readFileSync(path.join(folder, 'romfs', 'sub', 'grande')).equals(big)).toBe(true);
    expect(readFileSync(path.join(folder, 'aoc', '0100abf008969001', 'keyfile.dat'), 'utf8')).toBe('dlc');
    // Conteúdo trocado, arquivo cortado, outro jogo e nome que sairia da pasta: nada disso passa.
    const damaged = fullNup([base]);
    damaged[damaged.length - 1] ^= 1;
    writeFileSync(file, damaged);
    await expect(extract(file, title, folder)).rejects.toThrow();
    writeFileSync(file, fullNup([base]).subarray(0, -16));
    await expect(extract(file, title, folder)).rejects.toThrow('incompleto');
    writeFileSync(file, fullNup([base]));
    await expect(extract(file, 0x01008db008c2c000n, folder)).rejects.toThrow('não está');
    writeFileSync(file, fullNup([{ ...base, files: { ...base.files, 'romfs/..': Buffer.from('x') } }]));
    await expect(extract(file, title, folder)).rejects.toThrow('nome');
  });

  it('avisa que o .nup é de outra versão antes de preparar', () => {
    // Jogo base 1.0.0 com uma atualização: vale a atualização. Cada pacote traz o ID de compilação nos dados extras.
    const withBuilds = (...packages: [kind: number, version: number, build: string][]) => {
      const data = Buffer.concat([nup(...packages.map(() => 0x0100f43008c44000n)), Buffer.alloc(48 * packages.length)]);
      packages.forEach(([kind, version, build], index) => {
        const at = 0x80 + 0x30 + 0x40 * index;
        const meta = 0x80 + 0x30 + 0x40 * packages.length + 48 * index;
        data.writeUInt32LE(version, at + 0x14);
        data[at + 0x18] = kind;
        data.writeBigUInt64LE(BigInt(meta), at + 0x20);
        data.writeUInt32LE(48, at + 0x28);
        data.writeUInt16LE(4, meta); // versão para exibir, antes do ID
        data.writeUInt32LE(2, meta + 4);
        data.writeUInt16LE(7, meta + 10);
        data.writeUInt32LE(30, meta + 14);
        Buffer.from(build, 'hex').copy(data, meta + 18);
      });
      return data;
    };
    const file = path.join(root, 'za.nup');
    const paths = { roms: { 'legends-za': file } };
    writeFileSync(file, withBuilds([0, 0, '7222e13ecf6adb32'], [1, 0x70000, '00112233445566aa']));
    expect(fileProblem('legends-za', file, {})).toBe('OTHER_VERSION');
    expect(planLaunch(root, { gameId: 'legends-za', paths }).error).toMatchObject({ code: 'OTHER_VERSION', version: '1.0.0, 2.0.0, 2.0.1, 2.0.2' });
    // 2.0.1: o programa não a conhece, mas ela abre como 2.0.2.
    writeFileSync(file, withBuilds([0, 0, '7222e13ecf6adb32'], [1, 0x50000, 'bce5d5393b5aa3a8']));
    expect(fileProblem('legends-za', file, {})).toBeNull();
    writeFileSync(file, withBuilds([0, 0, '7222e13ecf6adb32'], [1, 0x60000, 'b1f12fd919eae86a']));
    expect(fileProblem('legends-za', file, {})).toBeNull();
    writeFileSync(file, withBuilds([0, 0, '7222e13ecf6adb32']));
    expect(fileProblem('legends-za', file, {})).toBeNull();
  });

  it('leva o save mais novo entre a pasta do jogo e saves/', () => {
    const save = path.join(root, 'sync', 'violet.sav');
    const inner = path.join(root, 'sync', 'jogo', 'save_0', 'main');
    mkdirSync(path.dirname(save), { recursive: true });
    const valid = (data: Buffer) => data.length === 4;
    writeFileSync(save, 'novo');
    syncSave(save, inner, valid);
    expect(readFileSync(inner, 'utf8')).toBe('novo');
    writeFileSync(inner, 'jogo');
    utimesSync(inner, new Date(), new Date(Date.now() + 5000));
    syncSave(save, inner, valid);
    expect(readFileSync(save, 'utf8')).toBe('jogo');
    writeFileSync(inner, 'x'); // gravação pela metade: não substitui o save bom
    utimesSync(inner, new Date(), new Date(Date.now() + 9000));
    syncSave(save, inner, valid);
    expect(readFileSync(save, 'utf8')).toBe('jogo');
    expect(readFileSync(inner, 'utf8')).toBe('jogo');
  });

  it('prepara um jogo por vez e conta como terminou', async () => {
    type Progress = { percent?: number; done?: boolean; error?: boolean };
    const run = (script: string, ready: boolean) => new Promise<Progress[]>(resolve => {
      const seen: Progress[] = [];
      const started = prepareGame('x', () => ({
        program: process.execPath, args: ['-e', script], ready: () => ready, failed: (line: string) => line.startsWith('error '),
        percent: (line: string) => (line.startsWith('progress ') ? Number(line.slice(9)) : null),
      }), (progress: Progress) => { seen.push(progress); if (progress.done) resolve(seen); });
      expect(started).toBe(true);
      expect(prepareGame('y', () => { throw new Error('não deveria começar'); }, () => {})).toBe(false);
    });
    expect((await run('console.log("progress 40");console.log("progress 100")', true)).map(item => item.percent ?? item.error)).toEqual([0, 40, 99, false]);
    expect((await run('console.log("error sem espaço")', true)).at(-1)).toMatchObject({ done: true, error: true });
    expect((await run('process.exit(2)', true)).at(-1)).toMatchObject({ error: true });
    expect((await run('', false)).at(-1)).toMatchObject({ error: true });
  });

  it('prepara em etapas, e uma falha impede a seguinte', async () => {
    const trail = path.join(root, 'etapas');
    const step = (name: string, code = 0) => ({
      program: process.execPath, args: ['-e', `require('fs').appendFileSync(${JSON.stringify(trail)},'${name}');process.exit(${code})`], ready: () => true, percent: () => null,
    });
    const run = (...steps: object[]) => new Promise(resolve => prepareGame('x', () => steps, (progress: { done?: boolean; error?: boolean }) => { if (progress.done) resolve(progress.error); }));
    expect(await run(step('a'), step('b'))).toBe(false);
    expect(await run(step('c', 1), step('d'))).toBe(true);
    expect(readFileSync(trail, 'utf8')).toBe('abc');
  });

  it('encerra o programa que não se fecha e reabre o que pediu nova tentativa', async () => {
    const attempts = path.join(root, 'tentativas');
    const run = (script: string) => new Promise(resolve => prepareGame('x', () => ({
      program: process.execPath, args: ['-e', script], ready: () => true, percent: () => null,
      ended: (line: string) => line === 'pronto', again: (line: string) => line === 'de novo',
    }), (progress: { done?: boolean; error?: boolean }) => { if (progress.done) resolve(progress.error); }));
    expect(await run('console.log("pronto");setInterval(()=>{},1000)')).toBe(false);
    const script = `const fs=require('fs'),f=${JSON.stringify(attempts)};fs.appendFileSync(f,'x');if(fs.readFileSync(f).length<3){console.log('de novo');process.exit(1)}console.log('pronto');setInterval(()=>{},1000)`;
    expect(await run(script)).toBe(false);
    expect(readFileSync(attempts, 'utf8')).toBe('xxx');
  });

  it('lê o andamento de Sword e Shield nos arquivos da montagem', () => {
    const folder = path.join(root, '.gamebuild');
    expect(recomp.buildPercent(folder)).toBeNull();
    mkdirSync(folder);
    expect(recomp.buildPercent(folder)).toBe(15);
    writeFileSync(path.join(folder, 'gen_main.log'), 'main: progress 10/100 files 1\nmain: progress 50/100 files 4\n');
    expect(recomp.buildPercent(folder)).toBeCloseTo(15 + 85 * 0.2 * 0.125);
    for (const [name, chunks] of [['main', 5], ['sdk', 3], ['subsdk0', 1], ['subsdk1', 1]]) writeFileSync(path.join(folder, `gen_${name}.log`), `${name}: wrote ${chunks} chunks, 9s total\n`);
    for (let part = 0; part < 5; part++) writeFileSync(path.join(folder, `main_00${part}.o`), '');
    expect(recomp.buildPercent(folder)).toBeCloseTo(15 + 85 * (0.2 + 0.75 / 2));
  });

  it('avisa sobre ROM ausente, Switch e jogo desconhecido', () => {
    expect(planLaunch(root, { gameId: 'white', paths: {} }).error.code).toBe('ROM_MISSING');
    expect(planLaunch(root, { gameId: 'brilliant-diamond', paths: {} }).error.code).toBe('SWITCH_FILE_MISSING');
    expect(planLaunch(root, { gameId: 'legends-arceus', paths: {} }).error.code).toBe('SWITCH_FILE_MISSING');
    expect(planLaunch(root, { gameId: '../x', paths: {} }).error.code).toBe('UNKNOWN_GAME');
  });
});
