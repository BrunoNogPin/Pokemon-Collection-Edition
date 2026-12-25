// Leitura e gravação dos saves dos jogos que rodam dentro do launcher.
const path = require('node:path');
const fs = require('node:fs');

const MAX_SAVE_BYTES = 16 * 1024 * 1024; // estados salvos e os saves de Scarlet/Violet passam de 4 MB

function readSave(file) {
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
}

/** Guarda em saves/backups o save como estava antes desta sessão. */
function backupSave(file) {
  if (!fs.existsSync(file)) return;
  const directory = path.join(path.dirname(file), 'backups');
  fs.mkdirSync(directory, { recursive: true });
  fs.copyFileSync(file, path.join(directory, `${path.parse(file).name}.anterior.sav`));
}

/** Cópia com data e hora, antes de o launcher trocar ou alterar um save. */
function archiveSave(file, move = false) {
  if (!fs.existsSync(file)) return;
  const directory = path.join(path.dirname(file), 'backups', 'launcher');
  fs.mkdirSync(directory, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 23).replace(/[:.]/g, '-');
  const { name, ext } = path.parse(file);
  const copy = path.join(directory, `${name}.${stamp}${ext}`);
  fs.copyFileSync(file, copy);
  if (move) fs.rmSync(file);
}

/** Grava num arquivo temporário e troca: uma queda no meio não corrompe o save. */
function writeSave(file, data) {
  if (!(data instanceof Uint8Array) || data.length === 0 || data.length > MAX_SAVE_BYTES) return false;
  const temporary = `${file}.tmp`;
  try {
    fs.writeFileSync(temporary, data);
    fs.renameSync(temporary, file);
    return true;
  } catch (error) {
    console.error('[saves]', error);
    fs.rmSync(temporary, { force: true });
    return false;
  }
}

module.exports = { readSave, archiveSave, backupSave, writeSave };
