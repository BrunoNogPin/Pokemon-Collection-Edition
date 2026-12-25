import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Testa o processo principal (CommonJS) com ROMs falsas: só o cabeçalho importa.
const require = createRequire(import.meta.url);
const { identifyHeader, switchGamesIn } = require('../../electron/roms.cjs');
const { engineFor, fileProblem, needsFolder, gameIds, planLaunch, unprepared } = require('../../electron/launch.cjs');
const { canResume, recordClose, recordOpen } = require('../../electron/resume.cjs');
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
    expect(planLaunch(root, { gameId: 'brilliant-diamond', paths: { roms: { 'brilliant-diamond': rom } } }).error.code).toBe('EMULATOR_MISSING');
    const paths = { roms: { sword: rom } };
    expect(planLaunch(root, { gameId: 'sword', paths }).error.code).toBe('SWITCH_NEEDS_FOLDER');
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
    expect(fileProblem('brilliant-diamond', locked, {})).toBeNull();
    expect(fileProblem('emerald', path.join(root, 'notas.txt'), {})).toBe('NOT_A_GAME_FILE');
    expect(unprepared(root, { scarlet: file, emerald: 'e.gba' })).toEqual(['scarlet']);
    // Preparado: abre com o save em saves/. Trocar a cópia ou o motor pede o preparo de novo.
    const data = recomp.dataFolder(root, 'scarlet');
    mkdirSync(data, { recursive: true });
    writeFileSync(path.join(data, '.launcher-ready'), JSON.stringify({ engine: 'v0.26.0', source: `arquivo ${nup(1n, 2n).length}` }));
    expect(planLaunch(root, { gameId: 'scarlet', paths: {} })).toMatchObject({ ok: true, recomp: true, save: path.join(root, 'saves', 'scarlet.sav') });
    writeFileSync(file, nup(0x0100a3d008c5c000n));
    expect(planLaunch(root, { gameId: 'scarlet', paths: {} }).error.code).toBe('NEEDS_PREPARE');
  });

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

  it("abre Let's Go, Arceus, Sword e Shield só pela pasta extraída", () => {
    const nupFile = path.join(root, 'Roms', 'a-sword.nup');
    writeFileSync(nupFile, nup(0x0100abf008968000n));
    expect(planLaunch(root, { gameId: 'sword', paths: {} }).error.code).toBe('SWITCH_NEEDS_FOLDER');
    const emulator = path.join(root, 'emulador.exe');
    writeFileSync(emulator, '');
    expect(planLaunch(root, { gameId: 'sword', paths: { emulators: { switch: emulator } } }).error.code).toBe('ROM_MISSING');
    // Com o .nup e a pasta juntos, vale a que abre.
    const sword = extracted(path.join(root, 'Roms', 'z-sword'), 'a3b75bcd3311385a');
    expect(planLaunch(root, { gameId: 'sword', paths: {} }).error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'swsh' });
    const eevee = extracted(path.join(root, 'eevee'), '5831ec64d6b696fd');
    const shield = extracted(path.join(root, 'shield'), '00', 0x01008db008c2c000n);
    const other = extracted(path.join(root, 'versao errada'), '00', 0x01001f5010dfa000n);
    expect([sword, eevee, shield, other].map(folder => switchGamesIn(folder))).toEqual([['sword'], ['lets-go-eevee'], ['shield'], []]);
    // Escolha à mão: a pasta certa entra; a de outro jogo ou versão e uma pasta qualquer são recusadas.
    expect(planLaunch(root, { gameId: 'lets-go-eevee', paths: { roms: { 'lets-go-eevee': eevee } } }).error).toMatchObject({ code: 'ENGINE_MISSING', engineId: 'letsgo' });
    expect(fileProblem('lets-go-eevee', eevee, {})).toBeNull();
    expect(fileProblem('lets-go-pikachu', eevee, {})).toBe('OTHER_GAME_FOLDER');
    expect(fileProblem('legends-arceus', other, {})).toBe('OTHER_VERSION');
    expect(fileProblem('legends-arceus', root, {})).toBe('NOT_A_GAME_FOLDER');
    // Quem usa emulador continua escolhendo o arquivo dele.
    expect(needsFolder('sword', {})).toBe(true);
    expect(needsFolder('sword', { emulators: { switch: 'e.exe' } })).toBe(false);
    expect(needsFolder('scarlet', {})).toBe(false);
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
    writeFileSync(file, withBuilds([0, 0, '7222e13ecf6adb32'], [1, 0x50000, 'bce5d5393b5aa3a8']));
    expect(fileProblem('legends-za', file, {})).toBe('OTHER_VERSION');
    expect(planLaunch(root, { gameId: 'legends-za', paths }).error).toMatchObject({ code: 'OTHER_VERSION', version: '1.0.0, 2.0.0, 2.0.2' });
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

  it('muda só a opção pedida na configuração do recompilado', () => {
    expect(recomp.setOptions('aspect = original\nfullscreen = 0\nvolume = 0.50\n', { fullscreen: 1 })).toBe('aspect = original\nfullscreen = 1\nvolume = 0.50\n');
    expect(recomp.setOptions('', { fullscreen: 0 })).toBe('fullscreen = 0\n');
  });

  it('avisa sobre ROM ausente, Switch e jogo desconhecido', () => {
    expect(planLaunch(root, { gameId: 'white', paths: {} }).error.code).toBe('ROM_MISSING');
    expect(planLaunch(root, { gameId: 'brilliant-diamond', paths: {} }).error.code).toBe('ROM_MISSING');
    expect(planLaunch(root, { gameId: 'legends-arceus', paths: {} }).error.code).toBe('SWITCH_FOLDER_MISSING');
    expect(planLaunch(root, { gameId: '../x', paths: {} }).error.code).toBe('UNKNOWN_GAME');
  });
});
