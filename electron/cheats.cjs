// Cheats de cada jogo: só valem com a permissão dada nas Configurações do launcher. Sem ela ficam guardados à parte, e
// voltam como estavam quando ela é dada de novo.
const path = require('node:path');
const fs = require('node:fs');

const parkedFile = saves => path.join(saves, 'launcher-cheats.json');
function readParked(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) ?? {}; } catch { return {}; }
}

/** engine: { readCheats, writeCheats } do motor deste jogo. Chamado antes de o jogo abrir. */
function applyPermission(game, { readCheats, writeCheats }, allowed) {
  const file = parkedFile(game.saves);
  const parked = readParked(file);
  const active = readCheats(game).filter(cheat => cheat.on).map(cheat => cheat.id);
  const waiting = Array.isArray(parked[game.gameId]) ? parked[game.gameId] : [];
  if (allowed ? waiting.length === 0 : active.length === 0) return;
  if (allowed) delete parked[game.gameId];
  else parked[game.gameId] = active;
  fs.writeFileSync(file, JSON.stringify(parked));
  writeCheats(game, allowed ? [...new Set([...active, ...waiting])] : []);
}

module.exports = { applyPermission };
