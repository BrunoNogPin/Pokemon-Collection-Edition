// O gerador do launcher (electron/gerador) no lugar do que vem nos motores de Switch: divide entre os núcleos do processador
// a tradução do código do jogo, a etapa que mais segurava o preparo. Se ele falhar, abre sozinho o original.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PROGRAM = path.join(__dirname, 'gerador', 'gerador.exe');
const WORKER_BYTES = 1.5 * 1024 ** 3; // o que cada parte pede de memória livre, contando os compiladores que rodam junto

/** Variáveis que fazem o motor da pasta usar o gerador do launcher. Vazio se o motor não tiver o dele para aproveitar. */
function generatorEnv(engineFolder) {
  const has = (...names) => fs.existsSync(path.join(engineFolder, ...names));
  // O motor de Legends: Arceus traz o tradutor em arquivos .py; os outros, num programa.
  const folder = has('lasgen', 'lasgen.exe') ? path.join(engineFolder, 'lasgen') : has('gen', 'gen.py') && has('python', 'python312.dll') ? engineFolder : null;
  if (!folder || !fs.existsSync(PROGRAM)) return {};
  const parts = Math.max(1, Math.min(Math.floor(os.cpus().length / 2), Math.floor(os.freemem() / WORKER_BYTES)));
  // Estes motores reservam 2 GB por compilador, que usa uns 100 MB: com a memória real, um PC de 16 GB abriria só 6.
  const ram = os.totalmem() > 11 * 1024 ** 3 ? { LAUNCHER_RAM_MB: '24576' } : {};
  return { LARECOMP_GEN: PROGRAM, GERADOR_PASTA: folder, GERADOR_PARTES: String(parts), ...ram };
}

module.exports = { generatorEnv };
