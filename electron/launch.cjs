// Decide com qual programa abrir um jogo e com quais argumentos. Sem efeitos colaterais além de ler o disco.
const path = require('node:path');
const fs = require('node:fs');
const { groups: catalog } = require('../src/data/catalog.json');
const { ENGINES, engineExecutable } = require('./engines.cjs');
const { TITLES: FULLDEX_3DS_GAMES, dumpState, isPrepared } = require('./n3ds.cjs');
const recomp = require('./recomp.cjs');
const { ROM_EXTENSIONS, SWITCH_EXTENSIONS, NUP_EXTENSION, FOLDER_ONLY, readGameCode, scanRoms, switchGamesIn, nupOtherVersion, folderGame } = require('./roms.cjs');

// Jogos que o FullDex v1.9.3 (versão fixada) lista no README do pacote.
const FULLDEX_GAMES = new Set(['diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver', 'black', 'white', 'black2', 'white2']);
const FULLDEX_GBA_GAMES = new Set(['ruby', 'sapphire', 'emerald', 'firered', 'leafgreen']);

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
  // Sun e Moon ainda não existem no FullDex.
  if (platform === '3ds') return gameId in FULLDEX_3DS_GAMES ? 'fulldex' : 'azahar';
  return recomp.GAMES[gameId]?.engine ?? null;
}

/** Arquivos que servem para um jogo. */
function extensionsFor(gameId) {
  if (platformOf(gameId) !== 'switch') return ROM_EXTENSIONS;
  return gameId in recomp.GAMES && !FOLDER_ONLY.has(gameId) ? [...SWITCH_EXTENSIONS, NUP_EXTENSION] : SWITCH_EXTENSIONS;
}

const text = value => (typeof value === 'string' && value.length <= 1024 && !value.startsWith('<') ? value : '');
const isFile = file => { try { return fs.statSync(file).isFile(); } catch { return false; } };
const isFolder = file => { try { return fs.statSync(file).isDirectory(); } catch { return false; } };
/** Sem emulador de Switch escolhido, estes jogos só abrem pela pasta extraída. */
const needsFolder = (gameId, paths) => FOLDER_ONLY.has(gameId) && !text(paths?.emulators?.switch).trim();

/** ROMs disponíveis: escolhidas à mão nas Configurações valem mais que as encontradas nas pastas. */
function availableRoms(root, paths) {
  const directories = [path.join(root, 'Roms')];
  const custom = text(paths?.romsDir);
  if (custom && path.isAbsolute(custom)) directories.unshift(custom);
  const roms = scanRoms(directories);
  for (const [gameId, file] of Object.entries(paths?.roms ?? {})) {
    const platform = platformOf(gameId);
    if (!platform || !text(file)) continue;
    if (isFolder(file) ? switchGamesIn(file).includes(gameId) : extensionsFor(gameId).includes(path.extname(file).toLowerCase()) && isFile(file)) {
      roms[gameId] = file;
    }
  }
  return roms;
}

/** Por que um arquivo escolhido à mão não serve para o jogo, ou null. */
function fileProblem(gameId, file, paths) {
  if (isFolder(file)) {
    if (switchGamesIn(file).includes(gameId)) return null;
    if (folderGame(file) === gameId) return 'OTHER_VERSION';
    return isFile(path.join(file, 'exefs', 'main')) ? 'OTHER_GAME_FOLDER' : 'NOT_A_GAME_FOLDER';
  }
  const extension = path.extname(file).toLowerCase();
  if (!extensionsFor(gameId).includes(extension)) return 'NOT_A_GAME_FILE';
  if (extension === NUP_EXTENSION) return !switchGamesIn(file).includes(gameId) ? 'OTHER_GAME_FILE' : nupOtherVersion(file, gameId) ? 'OTHER_VERSION' : null;
  if (!(gameId in recomp.GAMES) || text(paths?.emulators?.switch).trim()) return null;
  return FOLDER_ONLY.has(gameId) ? 'SWITCH_NEEDS_FOLDER' : 'SWITCH_NEEDS_OPEN_COPY';
}

/** Jogos recompilados que ainda vão passar pelo preparo. */
function unprepared(root, roms) {
  return Object.keys(recomp.GAMES).filter(id => roms[id] && switchGamesIn(roms[id]).includes(id) && !recomp.isPrepared(root, id, roms[id]));
}

function savesDirectory(root, paths) {
  const custom = text(paths?.savesDir);
  return custom && path.isAbsolute(custom) ? custom : path.join(root, 'saves');
}

/**
 * Arquivo de save de cada jogo. GB/GBC/GBA do launcher usam o nome da ROM; os demais, o id do jogo.
 * O melonDS grava ao lado da ROM.
 */
function saveFile(root, paths, gameId, rom) {
  const saves = savesDirectory(root, paths);
  const byId = path.join(saves, `${gameId}.sav`);
  if (!rom) return byId;
  const engine = engineFor(gameId);
  if (engine === 'mgba') {
    // Save importado antes de o jogo ser escolhido fica com o id: continua valendo se não há um com o nome da ROM.
    const byRom = path.join(saves, `${path.parse(rom).name}.sav`);
    return !isFile(byRom) && isFile(byId) ? byId : byRom;
  }
  if (engine === 'melonds') return path.join(path.dirname(rom), `${path.parse(rom).name}.sav`);
  return byId;
}

/**
 * Aberto direto num jogo, o FullDex só liga o widescreen e a segunda tela integrada se receber a tabela
 * de funções dele (data/funcs/<código>.txt). HeartGold e SoulSilver não têm arquivo: já vêm no programa.
 */
function fulldexTables(executable, rom) {
  const table = path.join(path.dirname(executable), 'data', 'funcs', `${readGameCode(rom)}.txt`);
  return ['--jit', ...(isFile(table) ? ['--funcs', table] : [])];
}

function engineArgs(engineId, { rom, gameId, save, fullscreen, executable }) {
  switch (engineId) {
    case 'fulldex':
      // GBA: o FullDex só abre direto com exatamente estes dois argumentos.
      if (FULLDEX_GBA_GAMES.has(gameId)) return ['--rom', rom];
      return [rom, '--save', save, ...fulldexTables(executable, rom), ...(fullscreen ? ['--fullscreen'] : [])];
    default: // melonDS, Azahar
      return [...(fullscreen ? ['-f'] : []), rom];
  }
}

const fail = (code, message, extra) => ({ ok: false, error: { code, message, ...extra } });

function planLaunch(root, request) {
  const { gameId, paths, fullscreen } = request ?? {};
  const platform = typeof gameId === 'string' ? platformOf(gameId) : null;
  if (!platform) return fail('UNKNOWN_GAME', 'Jogo desconhecido.');

  const rom = availableRoms(root, paths)[gameId];
  if (!rom && needsFolder(gameId, paths)) return fail('SWITCH_FOLDER_MISSING', 'Falta a pasta extraída deste jogo.');
  if (!rom && gameId in recomp.GAMES && !FOLDER_ONLY.has(gameId)) return fail('SWITCH_FILE_MISSING', 'Falta o arquivo .nup deste jogo.');
  if (!rom) return fail('ROM_MISSING', 'ROM não encontrada. Coloque-a na pasta Roms ou escolha o arquivo nas Configurações (F1).');

  const saves = savesDirectory(root, paths);
  const save = saveFile(root, paths, gameId, rom);
  // Emulador escolhido pelo usuário substitui o motor do launcher (GB, GBC e GBA usam o mesmo campo).
  const slot = platform === 'gb' || platform === 'gbc' ? 'gba' : platform;
  const custom = text(paths?.emulators?.[slot]).trim();
  // Cópia aberta de Switch (.nup ou pasta extraída): só o recompilado a entende, com ou sem emulador escolhido.
  const open = platform === 'switch' && !SWITCH_EXTENSIONS.includes(path.extname(rom).toLowerCase());
  if (custom && !open) {
    if (path.extname(custom).toLowerCase() !== '.exe' || !isFile(custom)) {
      return fail('EMULATOR_PATH_INVALID', 'O emulador informado nas Configurações não foi encontrado.');
    }
    return { ok: true, engine: path.basename(custom, '.exe'), executable: custom, args: [rom], rom, saves };
  }

  // O recompilado destes jogos não lê .nup, e o emulador também não.
  if (FOLDER_ONLY.has(gameId) && !isFolder(rom)) return fail(custom ? 'ROM_MISSING' : 'SWITCH_NEEDS_FOLDER', 'Este jogo abre pela pasta extraída.');
  // Switch: o launcher não baixa jogos, emulador, chaves nem firmware; abre o que a pessoa já tem.
  if (platform === 'switch' && !open) {
    return gameId in recomp.GAMES ? fail('SWITCH_NEEDS_OPEN_COPY', 'Este jogo abre pelo arquivo .nup ou pela pasta extraída.')
      : fail('EMULATOR_MISSING', 'Escolha o seu emulador de Switch.');
  }
  if (open && !switchGamesIn(rom).includes(gameId)) return fail('OTHER_GAME_FILE', 'Este arquivo não é deste jogo.');
  if (open && nupOtherVersion(rom, gameId)) return fail('OTHER_VERSION', 'Esta cópia é de uma versão que não serve.', { version: recomp.GAMES[gameId].version });

  if (platform === '3ds' && dumpState(rom).state === 'encrypted') return fail('ROM_ENCRYPTED', 'Este arquivo de 3DS está criptografado.');

  const engineId = engineFor(gameId);
  const executable = engineExecutable(root, engineId);
  const engine = ENGINES[engineId];
  if (!executable) {
    return fail('ENGINE_MISSING', `Falta instalar o ${engine.name} (${engine.sizeMb} MB).`, { engineId, engine: engine.name, sizeMb: engine.sizeMb });
  }
  if (engine.builtin) {
    return { ok: true, engineId, builtin: true, engine: engine.name, rom, saves, save };
  }
  if (open) {
    if (!recomp.isPrepared(root, gameId, rom)) return fail('NEEDS_PREPARE', 'O jogo precisa ser preparado uma vez.', { engine: engine.name });
    return { ok: true, engineId, recomp: true, engine: engine.name, executable, rom, saves, save };
  }
  if (platform === '3ds' && engineId === 'fulldex') {
    if (!isPrepared(executable, gameId)) return fail('NEEDS_PREPARE', 'O jogo precisa ser preparado uma vez.', { engine: engine.name });
    return { ok: true, engineId, n3ds: true, engine: engine.name, executable, rom, saves, save };
  }
  return { ok: true, engineId, gba: FULLDEX_GBA_GAMES.has(gameId), engine: engine.name, executable, args: engineArgs(engineId, { rom, gameId, save, fullscreen, executable }), rom, saves, save };
}

module.exports = { fileProblem, needsFolder, unprepared, savesDirectory, engineFor, availableRoms, saveFile, planLaunch, gameIds: catalog.flatMap(group => group.games.map(game => game.id)) };
