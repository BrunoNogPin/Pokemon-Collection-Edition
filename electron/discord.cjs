// Mostra no Discord o que a pessoa está jogando. Conversa só com o programa do Discord aberto neste computador, pelo canal
// local que ele oferece; sem ele aberto, tenta de novo de tempos em tempos.
const net = require('node:net');

const [HELLO, FRAME, CLOSE, PING, PONG] = [0, 1, 2, 3, 4];
const RETRY_MS = 30_000;
const GAP_MS = 4000; // o Discord aceita 5 mudanças a cada 20 segundos
const CHANNELS = Array.from({ length: 10 }, (_, index) => `\\\\?\\pipe\\discord-ipc-${index}`);

/** Uma mensagem: tipo, tamanho e o texto em JSON. */
function encode(kind, content) {
  const body = Buffer.from(JSON.stringify(content));
  const head = Buffer.alloc(8);
  head.writeInt32LE(kind, 0);
  head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

/** Separa as mensagens inteiras que já chegaram; o resto espera o próximo pedaço. */
function decode(data) {
  const messages = [];
  let at = 0;
  while (data.length - at >= 8 && data.length - at - 8 >= data.readInt32LE(at + 4)) {
    const end = at + 8 + data.readInt32LE(at + 4);
    messages.push({ kind: data.readInt32LE(at), content: JSON.parse(data.subarray(at + 8, end).toString('utf8') || 'null') });
    at = end;
  }
  return { messages, rest: data.subarray(at) };
}

const text = value => (typeof value === 'string' && value.trim().length >= 2 ? value.trim().slice(0, 128) : undefined);

function createPresence({ channels = CHANNELS, gap = GAP_MS, retry = RETRY_MS } = {}) {
  let socket = null;
  let ready = false;
  let wanted = null; // { id, details, state, since }
  let sent = '';
  let sentAt = -Infinity;
  let timer = null;
  let nonce = 0;

  const later = (work, time) => { clearTimeout(timer); timer = setTimeout(work, time); timer.unref?.(); };
  const close = () => { ready = false; sent = ''; socket?.destroy(); socket = null; };
  const show = () => {
    if (!ready || !wanted) return;
    const activity = { details: text(wanted.details), state: text(wanted.state), timestamps: wanted.since ? { start: Math.floor(wanted.since / 1000) } : undefined };
    const now = JSON.stringify(activity);
    if (now === sent) return;
    const wait = sentAt + gap - Date.now();
    if (wait > 0) { later(show, wait); return; }
    sent = now;
    sentAt = Date.now();
    socket.write(encode(FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: String(++nonce) }));
  };
  /** Tenta os canais em ordem: cada Discord aberto usa um. */
  const connect = (index = 0) => {
    if (!wanted) return;
    if (index >= channels.length) { later(() => connect(), retry); return; }
    const { id } = wanted;
    const link = net.connect(channels[index]);
    let data = Buffer.alloc(0);
    let opened = false;
    socket = link;
    link.unref();
    link.once('connect', () => { opened = true; link.write(encode(HELLO, { v: 1, client_id: id })); });
    link.on('data', chunk => {
      try {
        const next = decode(Buffer.concat([data, chunk]));
        data = next.rest;
        for (const { kind, content } of next.messages) {
          if (kind === PING) link.write(encode(PONG, content));
          else if (kind === CLOSE) link.destroy();
          else if (content?.evt === 'READY') { ready = true; show(); }
          else if (content?.evt === 'ERROR') console.error('[discord]', content.data?.message);
        }
      } catch { link.destroy(); }
    });
    link.on('error', () => {});
    link.once('close', () => {
      if (socket !== link) return;
      close();
      if (opened) later(() => connect(), retry); else connect(index + 1);
    });
  };

  return {
    /** O que mostrar agora; null desliga e apaga do Discord (ele some junto com a conexão). */
    set(next) {
      const changed = next?.id !== wanted?.id;
      wanted = next;
      if (changed) { clearTimeout(timer); close(); connect(); } else show();
    },
  };
}

const isId = value => typeof value === 'string' && /^\d{17,20}$/.test(value);

module.exports = { createPresence, encode, decode, isId };
