import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isTextKey } from './i18n';
import { setPadLayout } from './input';

const require = createRequire(import.meta.url);
const { readControls, writeControls, rebindControl, resetControls, controlsEnv, applyPadLayout } = require('../../electron/engine-controls.cjs');
const n3ds = require('../../electron/n3ds-options.cjs');
const { readCheats, writeCheats } = require('../../electron/recomp-options.cjs');

let root: string;
beforeEach(() => { root = mkdtempSync(path.join(os.tmpdir(), 'botoes-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const fulldex = (engine: string, padLayout = 'standard') => ({ engine, gameId: 'x', folder: root, saves: root, padLayout });
const ofSwitch = (engine: string, padLayout = 'standard') => ({ engine: 'switch', gameId: 'x', padLayout, options: { engine, settings: path.join(root, 'larecomp.ini') } });
const read = (name: string) => readFileSync(path.join(root, name), 'utf8');

describe('troca de botões dos motores', () => {
  it.each(['gba', 'ds'])('%s: grava só o que mudou e volta ao padrão sem deixar linhas', engine => {
    const game = fulldex(engine);
    const own = readControls(game);
    let next = rebindControl(game, own, { action: 'a', kind: 'key', value: 'KeyT' });
    next = rebindControl(game, next, { action: 'b', kind: 'pad', value: 0 });
    writeControls(game, next);
    const file = engine === 'gba' ? 'settings.cfg' : 'ssrecomp.cfg';
    expect(read(file).split('\n').filter(line => line.startsWith('map_key'))).toEqual(['map_key_a=23']);
    expect(readControls(game)).toEqual(next);
    expect(next.a.pad).toBe(1); // os dois trocaram de botão
    writeControls(game, resetControls(game, resetControls(game, next, 'key'), 'pad'));
    expect(read(file).trim()).toBe('');
    expect(readControls(game)).toEqual(own);
  });

  it('segue o estilo Nintendo enquanto a pessoa não troca um botão', () => {
    expect(readControls(fulldex('ds', 'nintendo')).a.pad).toBe(1);
    expect(readControls(fulldex('ds')).a.pad).toBe(0);
  });

  it('recusa teclas do menu e guarda o START que a ponte aperta', () => {
    const game = fulldex('ds');
    const own = readControls(game);
    expect(rebindControl(game, own, { action: 'a', kind: 'key', value: 'F11' })).toBeNull();
    expect(rebindControl(game, own, { action: 'a', kind: 'pad', value: 9 })).toBeNull();
    expect(rebindControl(game, own, { action: 'constructor', kind: 'pad', value: 1 })).toBeNull();
    writeControls(game, rebindControl(game, own, { action: 'start', kind: 'pad', value: 11 }));
    expect(readControls(game).start.pad).toBe(11);
    expect(controlsEnv(game)).toMatchObject({ LAUNCHER_START_PAD: '8', LAUNCHER_START_KEY: '40' });
  });

  it.each(['zarecomp', 'pokev', 'letsgo', 'swsh', 'plarecomp'])('%s: troca no larecomp.ini e todo botão tem nome', engine => {
    const game = ofSwitch(engine);
    writeFileSync(game.options.settings, 'volume = 0.50\n');
    const next = rebindControl(game, readControls(game), { action: 'l', kind: 'key', value: 'KeyT' });
    writeControls(game, next);
    expect(read('larecomp.ini')).toContain('volume = 0.50\n');
    expect(read('larecomp.ini')).toContain('bind_key_l = T\n');
    expect(readControls(game)).toEqual(next);
    for (const action of Object.keys(next)) if (action.length > 2) expect(isTextKey(`ctl_${action}`), action).toBe(true);
    expect(rebindControl(game, next, { action: 'plus', kind: 'pad', value: 0 })).toBeNull();
  });

  it('muda o estilo do controle de Switch sem desfazer botões escolhidos um a um', () => {
    expect(applyPadLayout('', 'standard')).toEqual({ bind_pad_a: 'south', bind_pad_b: 'east', bind_pad_x: 'west', bind_pad_y: 'north' });
    expect(applyPadLayout('bind_pad_a = south\nbind_pad_b = east\nbind_pad_x = west\nbind_pad_y = north\n', 'nintendo').bind_pad_a).toBe('east');
    expect(applyPadLayout('bind_pad_a = lb\n', 'nintendo')).toEqual({});
  });
});

describe('opções de 3DS', () => {
  const game = () => ({ gameId: 'ultra-sun', folder: root });
  it.each(n3ds.OPTIONS as { id: string; values: string[]; labels: string[] }[])('$id tem nome e textos', ({ id, values, labels }) => {
    expect(isTextKey(`sw_${id}`)).toBe(true);
    expect(values).toHaveLength(labels.length);
    for (const label of labels) if (/^(lvl_|opt)/.test(label)) expect(isTextKey(label), label).toBe(true);
  });

  it('muda só o valor pedido nos dois arquivos', () => {
    mkdirSync(path.join(root, 'config'));
    mkdirSync(path.join(root, 'data'));
    writeFileSync(path.join(root, 'config/settings.toml'), 'layout = "Merged"\nresolution = 4.5\n');
    writeFileSync(path.join(root, 'data/settings.toml'), 'language = 1\n\n[options]\nOutlines = false\n');
    n3ds.writeOptions(game(), { layout: 'SideBySide', resolution: '6', n3_language: '5', n3_outlines: 'true', n3_bottom_rate: 'true', aspect: 'nada' });
    expect(read('config/settings.toml')).toBe('layout = "SideBySide"\nresolution = 6\n');
    expect(read('data/settings.toml')).toBe('language = 5\n\n[options]\n"Bottom screen in battle" = true\nOutlines = true\n');
    const value = (id: string) => n3ds.readOptions(game()).find((option: { id: string }) => option.id === id)?.value;
    expect([value('layout'), value('resolution'), value('n3_bottom_rate'), value('companion_party')]).toEqual(['SideBySide', '6', 'true', undefined]);
  });

  const now = (id: string) => n3ds.readOptions(game()).find((option: { id: string }) => option.id === id);

  it('desliga ao abrir o aumento de imagem que trava o jogo e o que não tem o arquivo de IA', () => {
    mkdirSync(path.join(root, 'config'));
    const opened = (value: string) => {
      writeFileSync(path.join(root, 'config/settings.toml'), `upscale = "${value}"\n`);
      n3ds.applyLaunch(game(), { pad: true });
      return n3ds.readToml(read('config/settings.toml'), 'upscale');
    };
    expect([now('upscale'), opened('Smooth'), opened('Ai')]).toEqual([undefined, 'Off', 'Off']);
    mkdirSync(path.join(root, 'models'));
    writeFileSync(path.join(root, 'models/textures.txa'), '');
    expect([now('upscale').values, opened('Smooth'), opened('Ai')]).toEqual([['Off', 'Ai'], 'Off', 'Ai']);
  });

  it('troca a interface do jogo em Ultra Sun', () => {
    const files = () => ['usumfix_off.txt', 'usumfix_pieces.txt'].map(name => existsSync(path.join(root, name)));
    expect([now('n3_battle_look').value, now('battle_buttons'), files()]).toEqual(['own', undefined, [false, false]]);
    n3ds.writeOptions(game(), { n3_battle_look: 'pieces' });
    expect([now('n3_battle_look').value, files()]).toEqual(['pieces', [false, true]]);
    n3ds.writeOptions(game(), { n3_battle_look: 'original' });
    expect([now('n3_battle_look').value, files()]).toEqual(['original', [true, false]]);
    n3ds.writeOptions(game(), { n3_battle_look: 'own' });
    expect(files()).toEqual([false, false]);
  });

  it('só oferece a interface nova nos outros jogos de 3DS com a nossa peça ao lado do FullDex', () => {
    const folder = path.join(root, '3ds', '000400000011C400');
    mkdirSync(folder, { recursive: true });
    const ids = () => n3ds.readOptions({ gameId: 'omega-ruby', folder }).map((option: { id: string }) => option.id).filter((id: string) => ['n3_battle_look', 'battle_buttons'].includes(id));
    expect(ids()).toEqual(['battle_buttons']);
    writeFileSync(path.join(root, 'SDL2_fulldex_launcher.dll'), '');
    expect(ids()).toEqual(['n3_battle_look']);
    n3ds.writeOptions({ gameId: 'omega-ruby', folder }, { n3_battle_look: 'original' });
    expect(ids()).toEqual(['battle_buttons', 'n3_battle_look']);
  });

  it('mostra a tela de salvar por cima do jogo, com opção de voltar à de antes', () => {
    n3ds.writeOptions(game(), { n3_save_over: 'false' });
    expect([now('n3_save_over').value, existsSync(path.join(root, 'usumfix_save_off.txt'))]).toEqual(['false', true]);
    n3ds.writeOptions(game(), { n3_save_over: 'true' });
    expect([now('n3_save_over').value, existsSync(path.join(root, 'usumfix_save_off.txt'))]).toEqual(['true', false]);
  });

  it('inclui o contorno das batalhas no que a opção de contorno tira, uma vez só', () => {
    const profile = 'titles/00040000001B5000/profile.toml';
    mkdirSync(path.dirname(path.join(root, profile)), { recursive: true });
    writeFileSync(path.join(root, profile), 'name = "a"\ndrops_when_off = ["@depth:f61db49f", "@depth:e2409473"]\n\n[advanced]\n');
    for (let time = 0; time < 2; time += 1) n3ds.applyLaunch(game(), { pad: true });
    expect(read(profile)).toBe('name = "a"\ndrops_when_off = ["@depth:f61db49f", "@depth:e2409473", "a9ec3967b2e970f1"]\n\n[advanced]\n');
  });

  it('faz as setas do teclado andarem sem controle, até a pessoa escolher', () => {
    const open = (pad: boolean) => { n3ds.applyLaunch(game(), { pad }); return now('dpad').value; };
    expect([open(false), open(true), open(false)]).toEqual(['CirclePad', 'Dpad', 'CirclePad']);
    n3ds.writeOptions(game(), { dpad: 'Dpad' });
    expect(open(false)).toBe('Dpad');
  });

  it('desliga os atalhos de velocidade juntos e volta ao que o jogo escolheu', () => {
    n3ds.writeOptions(game(), { n3_hacks: 'false' });
    expect(read('data/settings.toml').match(/= false/g)).toHaveLength(10);
    n3ds.writeOptions(game(), { n3_hacks: 'default' });
    expect(read('data/settings.toml').trim()).toBe('');
  });
});

describe('controles de 3DS', () => {
  const moves = (text: string) => Object.fromEntries(text.split(',').map(pair => pair.split(':').map(Number)));
  it('usa as teclas do launcher e põe cada botão no lugar do estilo escolhido', () => {
    const env = (style: string) => controlsEnv(fulldex('3ds', style));
    // O programa parte do estilo Nintendo: X é o A, Z é o B, e o A do controle é o da direita.
    expect(moves(env('standard').LAUNCHER_KEYS)).toMatchObject({ 27: 27, 29: 29, 43: 225, 40: 40 });
    expect(moves(env('standard').LAUNCHER_PADS)).toMatchObject({ 1: 0, 0: 1, 3: 2, 2: 3, 16: 16, 15: 15 });
    expect(moves(env('nintendo').LAUNCHER_PADS)).toMatchObject({ 1: 1, 0: 0, 3: 3, 2: 2 });
  });

  it('guarda a troca numa folha própria e a manda para a ponte', () => {
    const game = fulldex('3ds');
    mkdirSync(path.join(root, 'data'));
    writeControls(game, rebindControl(game, readControls(game), { action: 'a', kind: 'key', value: 'KeyZ' }));
    expect(read('data/launcher-controles.cfg').trim().split('\n').sort()).toEqual(['map_key_a=29', 'map_key_b=27']);
    expect(moves(controlsEnv(game).LAUNCHER_KEYS)).toMatchObject({ 27: 29, 29: 27 });
  });
});

it("trapaças de Let's Go: guarda os detalhes e não liga as duas de shiny juntas", () => {
  const game = ofSwitch('letsgo');
  writeFileSync(game.options.settings, 'cheats = combo:1\n');
  writeCheats(game, ['shiny', 'shinyHold', 'combo']);
  expect(read('larecomp.ini')).toBe('cheats = shiny,combo:1\n');
  const cheats = readCheats(game);
  expect(cheats.filter((cheat: { on: boolean }) => cheat.on).map((cheat: { id: string }) => cheat.id)).toEqual(['shiny', 'combo']);
  for (const { id } of cheats) expect(isTextKey(`cheat_${id}`), id).toBe(true);
  expect(readCheats(ofSwitch('zarecomp'))).toEqual([]);
});
