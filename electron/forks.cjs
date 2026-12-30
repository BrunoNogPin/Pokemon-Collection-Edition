// Programas nossos, feitos a partir do código dos originais (ver forks/README.md). Ficam ao lado do original, que não muda.
// Hoje há dois, os dois do FullDex: o programa que abre os jogos de Game Boy em tela larga e os de DS, e a peça das telas de 3DS.
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { engineExecutable } = require('./engines.cjs');

const FULLDEX_FORK = 'Pokemon Fulldex Launcher.exe';
/** A peça que redesenha a batalha, o menu do X e a tela de salvar de Ultra Sun e Ultra Moon. */
const N3DS_FORK = 'SDL2_fulldex_launcher.dll';
/** Cópias em que o FullDex conhece o mapa dos lados (gba/frontend/gb_wide.h), pelo SHA-1. As outras ficariam no tamanho de sempre. */
const WIDE_ROMS = {
  ea9bcae617fdf159b045185467ae58b2e4a48b9a: 'red', d7037c83e1ae5b39bde3c30787637ba1d4c48ce2: 'blue', cc7d03262ebfaf2f06772c1a480c7d9d5f4a38e1: 'yellow',
  d8b8a3600a465308c9953dfa04f0081c05bdcb94: 'gold', '49b163f7e57702bc939d642a18f591de55d92dae': 'silver',
  f4cd194bdee0d04ca4eac29e09b8e4e9d818c133: 'crystal', f2f52230b536214ef7c9924f483392993e226cfb: 'crystal',
};
const WIDE_GAMES = [...new Set(Object.values(WIDE_ROMS))];
const MAX_ROM_BYTES = 4 * 1024 * 1024;
const SAVE_BYTES = 32 * 1024;
const CLOCK_BYTES = 48; // Gold, Silver e Crystal guardam o relógio depois do save

const known = new Map();
function gameOf(rom) {
  try {
    const { size, mtimeMs } = fs.statSync(rom);
    const key = `${rom}|${size}|${mtimeMs}`;
    if (!known.has(key)) known.set(key, size <= MAX_ROM_BYTES ? WIDE_ROMS[createHash('sha1').update(fs.readFileSync(rom)).digest('hex')] ?? null : null);
    return known.get(key);
  } catch { return null; }
}

/** O programa que abre este jogo de Game Boy em tela larga, ou null. */
function wideProgram(root, gameId, rom) {
  if (!WIDE_GAMES.includes(gameId) || !rom) return null;
  const original = engineExecutable(root, 'fulldex');
  const executable = original && path.join(path.dirname(original), FULLDEX_FORK);
  return executable && fs.existsSync(executable) && gameOf(rom) === gameId ? executable : null;
}

/** O programa que abre os jogos de DS com as nossas opções, na pasta do FullDex, ou null: aí abre o original. */
function dsProgramIn(folder) {
  const executable = path.join(folder ?? '', FULLDEX_FORK);
  return folder && fs.existsSync(executable) ? executable : null;
}

/** Põe a nossa peça de 3DS na pasta de um jogo, no lugar em que a ponte espera a do programa; sem a nossa, fica a dele. */
function installScreens(fulldex, folder, target) {
  const own = path.join(path.dirname(fulldex), N3DS_FORK);
  const source = fs.existsSync(own) ? own : path.join(path.dirname(fulldex), '3ds', 'program', 'SDL2.dll');
  const file = path.join(folder, target);
  try {
    const wanted = fs.readFileSync(source);
    if (!fs.existsSync(file) || !fs.readFileSync(file).equals(wanted)) fs.writeFileSync(file, wanted);
  } catch (error) { console.error('[3ds]', error); }
}

/** O FullDex só abre um save com o nome dele: este é uma cópia, trocada com o da pessoa na abertura e no fechamento. */
const liveSave = (executable, gameId) => path.join(path.dirname(executable), 'gb-saves', `${gameId}.sav`);
/** Um save de Game Boy com algo dentro. */
const isGameBoySave = data => data.length >= SAVE_BYTES && data.length <= SAVE_BYTES + CLOCK_BYTES && data.subarray(0, SAVE_BYTES).some(byte => byte !== 0 && byte !== 0xff);

module.exports = { FULLDEX_FORK, N3DS_FORK, installScreens, WIDE_ROMS, WIDE_GAMES, wideProgram, dsProgramIn, liveSave, isGameBoySave };
