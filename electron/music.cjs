// Música de fundo: arquivos que a própria pessoa coloca na pasta music/ (nunca incluídos no projeto; as músicas do launcher ficam em assets/).
const path = require('node:path');
const fs = require('node:fs');

const EXTENSIONS = ['.mp3', '.ogg', '.wav', '.m4a', '.flac'];

const musicDirectory = root => path.join(root, 'music');

function listMusic(root) {
  try {
    return fs.readdirSync(musicDirectory(root), { withFileTypes: true })
      .filter(entry => entry.isFile() && EXTENSIONS.includes(path.extname(entry.name).toLowerCase()))
      .map(entry => entry.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

/** Só lê nomes que estão na lista: nada fora da pasta music/. */
function readMusic(root, name) {
  if (!listMusic(root).includes(name)) return null;
  return fs.readFileSync(path.join(musicDirectory(root), name));
}

module.exports = { musicDirectory, listMusic, readMusic };
