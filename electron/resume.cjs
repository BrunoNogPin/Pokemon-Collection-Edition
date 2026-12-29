// Quick Resume: o jogo volta de onde foi fechado. Só vale enquanto o save continuar igual ao do fechamento;
// se o Bank ou uma importação mexeu nele, o estado antigo desfaria a mudança e o jogo abre normalmente.
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { availableRoms, saveFile, gameIds } = require('./launch.cjs');
const { TITLES } = require('./n3ds.cjs');

const recordFile = saves => path.join(saves, 'launcher-resume.json');
const digest = file => (fs.existsSync(file) ? createHash('sha1').update(fs.readFileSync(file)).digest('hex') : null);

function readRecord(saves) {
  try {
    const record = JSON.parse(fs.readFileSync(recordFile(saves), 'utf8'));
    return record && typeof record === 'object' && !Array.isArray(record) ? record : {};
  } catch { return {}; }
}

function writeRecord(saves, record) {
  try { fs.writeFileSync(recordFile(saves), JSON.stringify(record)); } catch (error) { console.error('[resume]', error); }
}

const modified = file => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } };
/** Estados que cada motor guarda sozinho ao fechar. */
function closingStates(root, gameId, save) {
  const automatic = (folder, prefix) => {
    try { return fs.readdirSync(folder).filter(name => name.startsWith(prefix) && !/\.(previous|save|rom)$/.test(name)).map(name => path.join(folder, name)); } catch { return []; }
  };
  const fulldex = path.join(root, 'engines', 'fulldex', 'pokemon-ds-wide');
  return [
    save.replace(/\.sav$/, '.resume'),
    ...automatic(path.dirname(save), `${path.basename(save)}.state.auto-`),
    ...automatic(path.join(fulldex, 'states'), `${gameId}.ss.auto-`),
    ...(TITLES[gameId] ? [path.join(fulldex, '3ds', TITLES[gameId], 'launcher.state')] : []),
  ];
}

/** O motor deixou um estado para retomar? since: quando o jogo abriu; before: já havia um válido antes. */
const leftState = (root, gameId, save, since, before) => closingStates(root, gameId, save).some(file => modified(file) >= (before ? 1 : since));

/** Game Boy: o ponto guardado por último é o da tela larga (wide) ou o do launcher? Um não abre no outro. */
function pointFits(root, gameId, save, wide) {
  const own = save.replace(/\.sav$/, '.resume');
  const others = closingStates(root, gameId, save).filter(file => file !== own).map(modified);
  return (Math.max(0, ...others) > modified(own)) === wide;
}

/** Anota que o jogo abriu: se o launcher for encerrado antes dele, o estado deixado ainda pode ser reconhecido. */
function recordOpen(saves, gameId) {
  const record = readRecord(saves);
  record.open = { ...record.open, [gameId]: Date.now() };
  writeRecord(saves, record);
}

/** Anota o save do fechamento, ou esquece a retomada se o jogo não fechou bem. */
function recordClose(saves, gameId, save, resumable) {
  const record = readRecord(saves);
  const hash = resumable ? digest(save) : null;
  if (hash) record[gameId] = hash;
  else delete record[gameId];
  if (record.open) delete record.open[gameId];
  writeRecord(saves, record);
}

function canResume(saves, gameId, save, root) {
  const record = readRecord(saves);
  if (typeof record[gameId] === 'string' && record[gameId] === digest(save)) return true;
  // O launcher não viu o jogo fechar: vale o estado guardado depois da abertura e da última gravação do save.
  const openedAt = record.open?.[gameId];
  if (!root || typeof openedAt !== 'number') return false;
  const since = Math.max(openedAt, modified(save));
  return closingStates(root, gameId, save).some(file => modified(file) >= since);
}

/** Jogos que voltariam de onde pararam. */
function listResumable(root, paths) {
  const roms = availableRoms(root, paths);
  return gameIds.filter(id => {
    if (!roms[id]) return false;
    const save = saveFile(root, paths, id, roms[id]);
    return canResume(path.dirname(save), id, save, root);
  });
}

module.exports = { leftState, pointFits, recordOpen, recordClose, canResume, listResumable };
