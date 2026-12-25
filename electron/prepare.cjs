// Preparo único de um jogo (3DS e Switch): o programa dele monta o código a partir do arquivo da pessoa.
// Demora minutos e usa o processador inteiro, então só roda um por vez.
const { spawn } = require('node:child_process');

let preparing = null;

/**
 * setup() devolve { program, args, cwd, env, percent, failed, ready }: percent lê o andamento (0 a 100) de uma linha,
 * failed reconhece uma linha de erro e ready confirma o resultado no fim.
 * onProgress recebe { gameId, percent } e, no fim, { gameId, done, error }. Devolve false se há outro jogo em preparo.
 */
function prepareGame(gameId, setup, onProgress) {
  if (preparing) return preparing === gameId;
  preparing = gameId;
  let finished = false;
  const finish = error => {
    if (finished) return;
    finished = true;
    preparing = null;
    onProgress({ gameId, done: true, error });
  };
  try {
    const { program, args, cwd, env, percent, failed = () => false, ready } = setup();
    const child = spawn(program, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let error = false;
    const last = []; // as últimas linhas explicam a falha
    const follow = stream => {
      let pending = '';
      stream.setEncoding('utf8');
      stream.on('data', chunk => {
        const lines = (pending + chunk).split(/\r?\n/);
        pending = lines.pop();
        for (const line of lines) {
          const value = percent(line);
          if (value !== null) { onProgress({ gameId, percent: Math.min(99, Math.max(0, Math.floor(value))) }); continue; }
          if (failed(line)) error = true;
          if (line.trim()) { last.push(line); if (last.length > 20) last.shift(); }
        }
      });
    };
    follow(child.stdout);
    follow(child.stderr);
    child.once('error', reason => { console.error('[preparo]', reason); finish(true); });
    child.once('close', code => {
      let done = false;
      try { done = !error && code === 0 && ready(); } catch (reason) { console.error('[preparo]', reason); }
      if (!done) console.error(`[preparo] ${gameId} (código ${code})\n${last.join('\n')}`);
      finish(!done);
    });
    onProgress({ gameId, percent: 0 });
  } catch (reason) {
    console.error('[preparo]', reason);
    finish(true);
  }
  return true;
}

module.exports = { prepareGame };
