// A ponte (shim.c) que põe o menu do launcher nos jogos do FullDex, e o canal por onde ela conversa com o launcher.
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');

const SOURCE = path.join(__dirname, 'shim.c');
const OWN = ['SDL_PollEvent', 'SDL_GetKeyboardState', 'SDL_GameControllerGetButton', 'SDL_QueueAudio', 'SDL_OpenAudioDevice'];
const ORIGINAL = 'SDL2_fulldex.dll';
const STAMP = 'launcher-shim.txt';
const REPLY_TIMEOUT_MS = 3000;

/** Nomes que uma DLL oferece, para a ponte repassar tudo o que ela não trata. */
function exportNames(dll) {
  const data = fs.readFileSync(dll);
  const pe = data.readUInt32LE(0x3c);
  const table = pe + 24 + data.readUInt16LE(pe + 20);
  const offset = address => {
    for (let index = 0; index < data.readUInt16LE(pe + 6); index += 1) {
      const section = table + index * 40;
      const start = data.readUInt32LE(section + 12);
      if (address >= start && address < start + data.readUInt32LE(section + 16)) return address - start + data.readUInt32LE(section + 20);
    }
    throw new Error('DLL inválida');
  };
  const directory = offset(data.readUInt32LE(pe + 24 + 112));
  const names = offset(data.readUInt32LE(directory + 32));
  return Array.from({ length: data.readUInt32LE(directory + 24) }, (_, index) => {
    const at = offset(data.readUInt32LE(names + index * 4));
    return data.toString('latin1', at, data.indexOf(0, at));
  });
}

/**
 * Chama build com a pasta do gcc que vem no FullDex. Os jogos de 3DS já montados têm o deles aberto; sem nenhum,
 * o pacote (700 MB) é aberto numa pasta temporária e apagado em seguida.
 */
function withCompiler(fulldex, build) {
  const games = path.join(path.dirname(fulldex), '3ds');
  const ready = fs.readdirSync(games).map(name => path.join(games, name, 'tools', 'w64devkit', 'bin')).find(bin => fs.existsSync(path.join(bin, 'gcc.exe')));
  if (ready) return build(ready);
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-gcc-'));
  try {
    execFileSync(path.join(games, 'program', 'tools', 'w64devkit-x64.7z.exe'), ['-y', `-o${temporary}`], { windowsHide: true, timeout: 120_000, stdio: 'ignore' });
    return build(path.join(temporary, 'w64devkit', 'bin'));
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}

/**
 * Instala a ponte na pasta do programa, compilada com o gcc que vem no FullDex.
 * Devolve false se não deu: o jogo abre do mesmo jeito, com o menu do próprio FullDex.
 */
function installShim(fulldex, folder) {
  const target = path.join(folder, 'SDL2.dll');
  const stamp = path.join(folder, STAMP);
  const kept = path.join(folder, ORIGINAL);
  let original = null;
  try {
    const stamped = fs.existsSync(stamp) ? fs.readFileSync(stamp, 'utf8').split(' ') : [];
    const hash = file => createHash('sha1').update(fs.readFileSync(file)).digest('hex');
    // Uma SDL2.dll que não é a nossa veio de uma instalação ou atualização do FullDex: é ela a original.
    const current = hash(target);
    original = fs.existsSync(kept) && (stamped[1] === current || stamped.length === 1) ? fs.readFileSync(kept) : fs.readFileSync(target);
    const version = createHash('sha1').update(fs.readFileSync(SOURCE)).update(original).digest('hex');
    if (stamped[0] === version && stamped[1] === current) return true;
    const definitions = path.join(folder, 'launcher-shim.def');
    const built = path.join(folder, 'launcher-shim.dll');
    fs.writeFileSync(kept, original);
    fs.writeFileSync(definitions, ['EXPORTS', ...exportNames(kept).map(name => (OWN.includes(name) ? name : `${name} = SDL2_fulldex.${name}`)), ''].join('\n'));
    withCompiler(fulldex, compiler => execFileSync(path.join(compiler, 'gcc.exe'), ['-shared', '-O2', '-s', '-o', built, SOURCE, definitions, '-lgdi32', '-luser32'], {
      windowsHide: true, timeout: 30_000, env: { ...process.env, PATH: `${compiler};${process.env.PATH ?? ''}` },
    }));
    fs.renameSync(built, target);
    fs.writeFileSync(stamp, `${version} ${hash(target)}`);
    return true;
  } catch (error) {
    console.error('[ponte]', error);
    // Sem a ponte, a DLL original precisa estar no lugar.
    try { if (original) fs.writeFileSync(target, original); fs.rmSync(stamp, { force: true }); } catch (reason) { console.error('[ponte]', reason); }
    return false;
  }
}

/**
 * Canal com um jogo. onMenu recebe { x, y, width, height, colors } quando ele para para mostrar o menu.
 * send manda uma ordem; ask manda e espera a resposta que começa com a palavra dada (null se não vier).
 */
function createLink({ onMenu, onReady, onClosing, onLost }) {
  const name = `\\\\.\\pipe\\pokemon-launcher-${randomUUID()}`;
  const waiting = new Map();
  let socket = null;
  const receive = line => {
    const [word, ...values] = line.split(' ');
    if (word === 'menu') onMenu({ x: Number(values[0]), y: Number(values[1]), width: Number(values[2]), height: Number(values[3]), colors: values[4] ?? '' });
    else if (word === 'ready') onReady?.();
    else if (word === 'closing') onClosing?.();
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
    ask: (line, reply, timeout = REPLY_TIMEOUT_MS) => new Promise(resolve => {
      const finish = values => { clearTimeout(timer); waiting.delete(reply); resolve(values); };
      const timer = setTimeout(() => finish(null), timeout);
      waiting.set(reply, finish);
      if (!send(line)) finish(null);
    }),
    close: () => { socket?.destroy(); server.close(); },
  };
}

module.exports = { installShim, createLink };
