// Quick Resume: o jogo volta de onde foi fechado. Só vale enquanto o save continuar igual ao do fechamento;
// se o Bank ou uma importação mexeu nele, o estado antigo desfaria a mudança e o jogo abre normalmente.
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { availableRoms, saveFile, gameIds } = require('./launch.cjs');

const recordFile = saves => path.join(saves, 'launcher-resume.json');
const digest = file => (fs.existsSync(file) ? createHash('sha1').update(fs.readFileSync(file)).digest('hex') : null);

function readRecord(saves) {
  try {
    const record = JSON.parse(fs.readFileSync(recordFile(saves), 'utf8'));
    return record && typeof record === 'object' && !Array.isArray(record) ? record : {};
  } catch { return {}; }
}

/** Anota o save do fechamento, ou esquece a retomada se o jogo não fechou bem. */
function recordClose(saves, gameId, save, resumable) {
  const record = readRecord(saves);
  const hash = resumable ? digest(save) : null;
  if (hash) record[gameId] = hash;
  else delete record[gameId];
  try { fs.writeFileSync(recordFile(saves), JSON.stringify(record)); } catch (error) { console.error('[resume]', error); }
}

function canResume(saves, gameId, save) {
  const hash = readRecord(saves)[gameId];
  return typeof hash === 'string' && hash === digest(save);
}

/** Jogos que voltariam de onde pararam. */
function listResumable(root, paths) {
  const roms = availableRoms(root, paths);
  return gameIds.filter(id => {
    if (!roms[id]) return false;
    const save = saveFile(root, paths, id, roms[id]);
    return canResume(path.dirname(save), id, save);
  });
}

module.exports = { recordClose, canResume, listResumable };
