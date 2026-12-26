// Preparo único de um jogo (3DS e Switch): o programa dele monta o código a partir do arquivo da pessoa.
// Demora minutos e usa o processador inteiro, então só roda um por vez.
const { spawn, execFile } = require('node:child_process');

const MAX_ATTEMPTS = 20;
let preparing = null;

/**
 * setup() devolve a etapa ou as etapas, na ordem: { program, args, cwd, env, percent, failed, ready }. percent lê o andamento (0 a 100,
 * do preparo inteiro) de uma linha, failed reconhece uma linha de erro e ready confirma o resultado da etapa. Opcionais:
 * ended reconhece a linha final de um programa que não se fecha sozinho (ele é encerrado ali, ou junto com o launcher);
 * settled é esperado antes de encerrá-lo; started recebe cada linha; again, a linha que pede para abrir o programa de novo; poll lê o andamento de quem não o escreve.
 * onProgress recebe { gameId, percent } e, no fim, { gameId, done, error }. Devolve false se há outro jogo em preparo.
 */
function prepareGame(gameId, setup, onProgress) {
  if (preparing) return preparing === gameId;
  preparing = gameId;
  let finished = false;
  let shown = 0; // a barra nunca volta
  const report = value => { shown = Math.max(shown, Math.min(99, Math.floor(value))); onProgress({ gameId, percent: shown }); };
  const finish = error => {
    if (finished) return;
    finished = true;
    preparing = null;
    onProgress({ gameId, done: true, error });
  };
  try {
    const steps = [setup()].flat();
    let step = 0;
    let attempts = 0;
    const start = () => {
      const { program, args, cwd, env, percent, failed = () => false, started, ended, settled, again = () => false, poll, ready } = steps[step];
      const child = spawn(program, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const kill = () => child.kill();
      if (ended) process.once('exit', kill);
      const timer = poll && setInterval(() => { const value = poll(); if (value !== null) report(value); }, 3000);
      let retry = false;
      let error = false;
      let stopped = false;
      const last = []; // as últimas linhas explicam a falha
      const follow = stream => {
        let pending = '';
        stream.setEncoding('utf8');
        stream.on('data', chunk => {
          const lines = (pending + chunk).split(/\r?\n/);
          pending = lines.pop();
          for (const line of lines) {
            started?.(line);
            // Com os programas que ele abriu: o que ele ia fazer agora não é preciso.
            if (!stopped && ended?.(line)) {
              stopped = true;
              Promise.resolve(settled?.()).then(() => execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, failure => { if (failure) kill(); }));
            }
            const value = percent(line);
            if (value !== null) { report(value); continue; }
            if (again(line)) retry = true;
            if (failed(line)) error = true;
            if (line.trim()) { last.push(line); if (last.length > 20) last.shift(); }
          }
        });
      };
      follow(child.stdout);
      follow(child.stderr);
      child.once('error', reason => { clearInterval(timer); console.error('[preparo]', reason); finish(true); });
      child.once('close', async code => {
        clearInterval(timer);
        process.off('exit', kill);
        if (retry && attempts++ < MAX_ATTEMPTS && !finished) { start(); return; }
        let done = false;
        try { done = !error && (stopped || code === 0) && await ready(); } catch (reason) { console.error('[preparo]', reason); }
        if (!done) console.error(`[preparo] ${gameId} (código ${code})\n${last.join('\n')}`);
        if (!done || ++step === steps.length) { finish(!done); return; }
        try { start(); } catch (reason) { console.error('[preparo]', reason); finish(true); }
      });
    };
    start();
    onProgress({ gameId, percent: 0 });
  } catch (reason) {
    console.error('[preparo]', reason);
    finish(true);
  }
  return true;
}

module.exports = { prepareGame, isPreparing: () => preparing !== null };
