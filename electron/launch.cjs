// Decide com qual programa abrir um jogo e com quais argumentos. Sem efeitos colaterais além de ler o disco.
const path = require('node:path');
const fs = require('node:fs');
const { groups: catalog } = require('../src/data/catalog.json');
const { ENGINES, engineExecutable } = require('./engines.cjs');
const { ROM_EXTENSIONS, scanRoms } = require('./roms.cjs');

// Jogos que o FullDex v1.9.3 (versão fixada) lista no README do pacote.
const FULLDEX_GAMES = new Set(['platinum', 'heartgold', 'soulsilver', 'black', 'white', 'black-2', 'white-2']);
const FULLDEX_GBA_GAMES = new Set(['emerald', 'firered', 'leafgreen']);

function platformOf(gameId) {
  const group = catalog.find(entry => entry.games.some(game => game.id === gameId));
  if (!group) return null;
  const name = group.platform.toLowerCase();
  if (name.includes('game boy color')) return 'gbc';
  if (name.includes('game boy advance')) return 'gba';
  if (name.includes('game boy')) return 'gb';
  if (name.includes('3ds')) return '3ds';
  if (name.includes('nintendo ds')) return 'nds';
  return 'switch';
}

function engineFor(gameId) {
  const platform = platformOf(gameId);
  if (FULLDEX_GBA_GAMES.has(gameId)) return 'fulldex';
  if (platform === 'gb' || platform === 'gbc' || platform === 'gba') return 'mgba';
  if (platform === 'nds') return FULLDEX_GAMES.has(gameId) ? 'fulldex' : 'melonds';
  if (platform === '3ds') return 'azahar';
  return null;
}

const text = value => (typeof value === 'string' && value.length <= 1024 && !value.startsWith('<') ? value : '');
const isFile = file => { try { return fs.statSync(file).isFile(); } catch { return false; } };

/** ROMs disponíveis: escolhidas à mão nas Configurações valem mais que as encontradas nas pastas. */
function availableRoms(root, paths) {
  const directories = [path.join(root, 'Roms')];
  const custom = text(paths?.romsDir);
  if (custom && path.isAbsolute(custom)) directories.unshift(custom);
  const roms = scanRoms(directories);
  for (const [gameId, file] of Object.entries(paths?.roms ?? {})) {
    if (platformOf(gameId) && text(file) && ROM_EXTENSIONS.includes(path.extname(file).toLowerCase()) && isFile(file)) {
      roms[gameId] = file;
    }
  }
  return roms;
}

function savesDirectory(root, paths) {
  const custom = text(paths?.savesDir);
  return custom && path.isAbsolute(custom) ? custom : path.join(root, 'saves');
}

function engineArgs(engineId, { rom, gameId, saves, fullscreen }) {
  switch (engineId) {
    case 'fulldex':
      // GBA: o FullDex só abre direto com exatamente estes dois argumentos.
      if (FULLDEX_GBA_GAMES.has(gameId)) return ['--rom', rom];
      return [rom, '--save', path.join(saves, `${gameId}.sav`), ...(fullscreen ? ['--fullscreen'] : [])];
    case 'mgba':
      return ['-C', `savegamePath=${saves}`, ...(fullscreen ? ['-f'] : []), rom];
    default: // melonDS, Azahar
      return [...(fullscreen ? ['-f'] : []), rom];
  }
}

const fail = (code, message, extra) => ({ ok: false, error: { code, message, ...extra } });

function planLaunch(root, request) {
  const { gameId, paths, fullscreen } = request ?? {};
  const platform = typeof gameId === 'string' ? platformOf(gameId) : null;
  if (!platform) return fail('UNKNOWN_GAME', 'Jogo desconhecido.');
  if (platform === 'switch') return fail('UNSUPPORTED', 'Jogos de Switch ainda não podem ser abertos pelo launcher.');

  const rom = availableRoms(root, paths)[gameId];
  if (!rom) return fail('ROM_MISSING', 'ROM não encontrada. Coloque-a na pasta Roms ou escolha o arquivo nas Configurações (F1).');

  const saves = savesDirectory(root, paths);
  // Emulador escolhido pelo usuário substitui o motor do launcher (GB, GBC e GBA usam o mesmo campo).
  const slot = platform === 'gb' || platform === 'gbc' ? 'gba' : platform;
  const custom = text(paths?.emulators?.[slot]).trim();
  if (custom) {
    if (path.extname(custom).toLowerCase() !== '.exe' || !isFile(custom)) {
      return fail('EMULATOR_PATH_INVALID', 'O emulador informado nas Configurações não foi encontrado.');
    }
    return { ok: true, engine: path.basename(custom, '.exe'), executable: custom, args: [rom], rom, saves };
  }

  const engineId = engineFor(gameId);
  const executable = engineExecutable(root, engineId);
  const engine = ENGINES[engineId];
  if (!executable) {
    return fail('ENGINE_MISSING', `Falta instalar o ${engine.name} (${engine.sizeMb} MB).`, { engineId, engine: engine.name, sizeMb: engine.sizeMb });
  }
  return { ok: true, engineId, gba: FULLDEX_GBA_GAMES.has(gameId), engine: engine.name, executable, args: engineArgs(engineId, { rom, gameId, saves, fullscreen }), rom, saves };
}

module.exports = { platformOf, engineFor, availableRoms, planLaunch };
