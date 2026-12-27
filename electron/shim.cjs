// As pontes (electron/shim) que põem o menu do launcher nos jogos do FullDex e de Switch, e o canal por onde elas conversam.
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { createHash, randomUUID } = require('node:crypto');

const FOLDER = path.join(__dirname, 'shim');
/** dll: a que a ponte substitui; kept: o nome que a original passa a ter (sem ele, a original é a do Windows); engines: os motores que a usam. */
const SHIMS = {
  sdl2: { dll: 'SDL2.dll', kept: 'SDL2_fulldex.dll', source: 'sdl2.c', engines: ['fulldex'] },
  sdl3: { dll: 'SDL3.dll', kept: 'SDL3_launcher.dll', source: 'sdl3.c', engines: ['zarecomp', 'pokev', 'letsgo', 'plarecomp', 'swsh'] },
  unity: { dll: 'version.dll', source: 'unity.c', engines: ['udpre'] },
};
/** Presente em toda versão da ponte e em nenhuma SDL original. */
const MARK = Buffer.from('LAUNCHER_PIPE', 'utf16le');
const REPLY_TIMEOUT_MS = 3000;

/** Identifica o código das pontes: um teste confere se as DLLs prontas são dele. */
function sourceHash() {
  const hash = createHash('sha1');
  for (const name of ['common.h', 'framegen.comp', 'framegen.h', 'follower.h', 'battle.h', 'sdl2.c', 'sdl3.c', 'unity.c', 'unity.def']) hash.update(fs.readFileSync(path.join(FOLDER, name), 'utf8').replaceAll('\r\n', '\n'));
  hash.update(fs.readFileSync(path.join(__dirname, 'gerador', 'gerador.c'), 'utf8').replaceAll('\r\n', '\n'));
  return hash.digest('hex');
}

/**
 * Põe a ponte na pasta do programa, com a original ao lado.
 * Devolve false se não deu: o jogo abre do mesmo jeito, com o menu do próprio programa.
 */
function installShim(kind, folder) {
  const { dll, kept } = SHIMS[kind];
  const target = path.join(folder, dll);
  const original = kept && path.join(folder, kept);
  try {
    const shim = fs.readFileSync(path.join(FOLDER, dll));
    if (!original) {
      if (!fs.existsSync(target)) fs.writeFileSync(target, shim);
      const current = fs.readFileSync(target);
      if (!current.includes(MARK)) return false; // um mod da pessoa que entra pelo mesmo nome
      if (!current.equals(shim)) fs.writeFileSync(target, shim);
      return true;
    }
    const current = fs.readFileSync(target);
    // Uma DLL que não é a nossa veio de uma instalação ou atualização do motor: é ela a original.
    if (!current.includes(MARK)) fs.copyFileSync(target, original);
    if (!current.equals(shim)) fs.writeFileSync(target, shim);
    return true;
  } catch (error) {
    console.error('[ponte]', error);
    // Sem a ponte inteira, a DLL original precisa estar no lugar.
    try { if (original && fs.existsSync(original)) fs.copyFileSync(original, target); } catch (reason) { console.error('[ponte]', reason); }
    return false;
  }
}

/**
 * Canal com um jogo. onMenu recebe { x, y, width, height } quando ele para para mostrar o menu;
 * onFront, quando a pessoa volta à janela dele com o menu aberto; onFullscreen, quando ele entra ou sai da tela cheia.
 * send manda uma ordem; ask manda e espera a resposta que começa com a palavra dada (null se não vier).
 */
function createLink({ onMenu, onReady, onClosing, onLost, onFront, onFullscreen }) {
  const name = `\\\\.\\pipe\\pokemon-launcher-${randomUUID()}`;
  const waiting = new Map();
  let socket = null;
  const receive = line => {
    const [word, ...values] = line.split(' ');
    if (word === 'menu') onMenu({ x: Number(values[0]), y: Number(values[1]), width: Number(values[2]), height: Number(values[3]) });
    else if (word === 'ready') onReady?.();
    else if (word === 'closing') onClosing?.();
    else if (word === 'front') onFront?.();
    else if (word === 'fullscreen') onFullscreen?.(values[0] === '1');
    waiting.get(word)?.(values);
  };
  const server = net.createServer(connection => {
    socket = connection;
    let pending = '';
    connection.setEncoding('utf8');
    connection.on('data', chunk => {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop();
      lines.forEach(receive);
    });
    connection.on('error', () => {});
    connection.on('close', () => { if (socket === connection) { socket = null; onLost?.(); } });
  });
  server.on('error', error => console.error('[ponte]', error));
  const send = line => Boolean(socket?.write(`${line}\n`)) || Boolean(socket);
  return {
    name,
    ready: new Promise(resolve => { server.listen(name, resolve); server.once('error', resolve); }),
    send,
    /** Há um jogo do outro lado? */
    connected: () => socket !== null,
    ask: (line, reply, timeout = REPLY_TIMEOUT_MS) => new Promise(resolve => {
      const finish = values => { clearTimeout(timer); waiting.delete(reply); resolve(values); };
      const timer = setTimeout(() => finish(null), timeout);
      waiting.set(reply, finish);
      if (!send(line)) finish(null);
    }),
    close: () => { socket?.destroy(); server.close(); },
  };
}

module.exports = { SHIMS, sourceHash, installShim, createLink };
