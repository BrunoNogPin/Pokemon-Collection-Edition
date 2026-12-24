// Onde cada motor guarda os estados que a pessoa salvou no menu de pausa.
const path = require('node:path');
const fs = require('node:fs');

/** Arquivos existentes. folder: a pasta do programa (no 3DS, a do jogo). */
function manualStates({ engine, gameId, save, folder }) {
  if (engine === '3ds') return [path.join(folder, 'launcher-manual.state')].filter(file => fs.existsSync(file));
  if (engine === 'ds') return [`${save}.state`].filter(file => fs.existsSync(file));
  const states = path.join(folder, 'states');
  if (!fs.existsSync(states)) return [];
  return fs.readdirSync(states).filter(name => new RegExp(`^${gameId}(\\.\\d+)?\\.ss$`).test(name)).map(name => path.join(states, name));
}

module.exports = { manualStates };
