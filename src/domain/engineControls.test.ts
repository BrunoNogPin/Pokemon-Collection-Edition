import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { n3dsControls } from '../player/engineControls';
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
      n3ds.applyLaunch(game(), { padLayout: 'standard', pad: true });
      return n3ds.readToml(read('config/settings.toml'), 'upscale');
    };
    expect([now('upscale'), opened('Smooth'), opened('Ai')]).toEqual([undefined, 'Off', 'Off']);
    mkdirSync(path.join(root, 'models'));
    writeFileSync(path.join(root, 'models/textures.txa'), '');
    expect([now('upscale').values, opened('Smooth'), opened('Ai')]).toEqual([['Off', 'Ai'], 'Off', 'Ai']);
  });

  it('desliga e liga o desenho novo da batalha em Ultra Sun', () => {
    expect([now('n3_new_battle').value, now('battle_buttons')]).toEqual(['true', undefined]);
    n3ds.writeOptions(game(), { n3_new_battle: 'false' });
    expect([now('n3_new_battle').value, existsSync(path.join(root, 'usumfix_off.txt'))]).toEqual(['false', true]);
    n3ds.writeOptions(game(), { n3_new_battle: 'true' });
    expect(existsSync(path.join(root, 'usumfix_off.txt'))).toBe(false);
  });

  it('faz as setas do teclado andarem sem controle, até a pessoa escolher', () => {
    const open = (pad: boolean) => { n3ds.applyLaunch(game(), { padLayout: 'standard', pad }); return now('dpad').value; };
    expect([open(false), open(true), open(false)]).toEqual(['CirclePad', 'Dpad', 'CirclePad']);
    n3ds.writeOptions(game(), { dpad: 'Dpad' });
    expect(open(false)).toBe('Dpad');
  });

  it('mostra as teclas de cada estilo de controle', () => {
    const keys = () => n3dsControls('keyboard').slice(0, 4).map(({ value }) => value).join('');
    expect(keys()).toBe('ZXAS');
    setPadLayout('nintendo');
    expect(keys()).toBe('XZSA');
    setPadLayout('standard');
  });

  it('desliga os atalhos de velocidade juntos e volta ao que o jogo escolheu', () => {
    n3ds.writeOptions(game(), { n3_hacks: 'false' });
    expect(read('data/settings.toml').match(/= false/g)).toHaveLength(10);
    n3ds.writeOptions(game(), { n3_hacks: 'default' });
    expect(read('data/settings.toml').trim()).toBe('');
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
