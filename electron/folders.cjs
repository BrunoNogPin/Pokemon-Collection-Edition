// Duas pastas: a do programa (telas, pontes, ferramentas) e a da coleção (Roms, saves, engines, music).
// No projeto elas são a mesma. No executável, o programa fica em resources/app e a coleção, na pasta do .exe.
const path = require('node:path');
const fs = require('node:fs');

const programFolder = path.join(__dirname, '..');

/** A coleção já existente mais próxima, subindo a partir do executável; sem nenhuma, a própria pasta dele. */
function collectionFolder(from) {
  for (let folder = from; ; folder = path.dirname(folder)) {
    if (fs.existsSync(path.join(folder, 'Roms')) && fs.existsSync(path.join(folder, 'saves'))) return folder;
    if (path.dirname(folder) === folder) return from;
  }
}

module.exports = { programFolder, collectionFolder };
