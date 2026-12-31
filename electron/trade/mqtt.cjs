// Cliente mínimo de MQTT 3.1.1 (o que as trocas usam): recados curtos entre launchers, passados por retransmissores.
const tls = require('node:tls');
const net = require('node:net');
const { randomBytes } = require('node:crypto');

const KEEP_ALIVE_S = 40;
const MAX_PACKET = 256 * 1024;
const text = value => { const data = Buffer.from(value, 'utf8'); return Buffer.concat([Buffer.from([data.length >> 8, data.length & 255]), data]); };
function packet(head, body) {
  const size = [];
  let left = body.length;
  do { size.push((left & 127) | (left > 127 ? 128 : 0)); left >>= 7; } while (left > 0);
  return Buffer.concat([Buffer.from([head, ...size]), body]);
}

/**
 * Separa os pacotes de um fluxo que chega aos pedaços; erro se vier algo que não é MQTT. De um recado grande demais só passa o começo
 * (assunto e número, com cut = true), e o resto é pulado: fechar a ligação o traria de volta a cada tentativa.
 */
function createReader(onPacket) {
  let pending = Buffer.alloc(0), skip = 0;
  return chunk => {
    if (skip > 0) { const jump = Math.min(skip, chunk.length); skip -= jump; chunk = chunk.subarray(jump); }
    if (chunk.length > 0) pending = split(pending.length > 0 ? Buffer.concat([pending, chunk]) : chunk, onPacket, left => { skip = left; });
  };
}
function split(data, onPacket, onSkip) {
  for (;;) {
    let size = 0, shift = 0, at = 1;
    for (; ; at++) {
      if (at >= data.length) return data;
      size |= (data[at] & 127) << shift;
      shift += 7;
      if (!(data[at] & 128)) break;
      if (shift > 21) throw new Error('pacote inválido');
    }
    if (size > MAX_PACKET) {
      const body = data.subarray(at + 1), start = body.length < 2 ? 2 : 2 + body.readUInt16BE(0) + 2;
      if (body.length < start) return data;
      onPacket(data[0], body.subarray(0, start), true);
      if (body.length < size) { onSkip(size - body.length); return Buffer.alloc(0); }
      data = body.subarray(size);
      continue;
    }
    if (data.length < at + 1 + size) return data;
    onPacket(data[0], data.subarray(at + 1, at + 1 + size));
    data = data.subarray(at + 1 + size);
  }
}

/** Uma ligação que se refaz sozinha. onMessage(topic, Buffer, retained); onState(ligado). */
function connectBroker({ host, port, plain = false }, { onMessage, onState }) {
  const topics = new Set();
  let socket = null, ready = false, closed = false, wait = 1000, retry = null, beat = null, quiet = null, next = 1;
  const send = data => { if (socket && !socket.destroyed) socket.write(data); };
  const id = () => { next = next % 65535 + 1; return Buffer.from([next >> 8, next & 255]); };
  const subscribe = topic => { if (ready) send(packet(0x82, Buffer.concat([id(), text(topic), Buffer.from([1])]))); };
  const down = () => {
    clearInterval(beat); clearTimeout(quiet);
    socket?.destroy(); socket = null;
    if (ready) { ready = false; onState(false); }
    if (closed || retry) return;
    retry = setTimeout(() => { retry = null; open(); }, wait);
    retry.unref?.();
    wait = Math.min(60_000, wait * 2);
  };
  const alive = () => { clearTimeout(quiet); quiet = setTimeout(down, KEEP_ALIVE_S * 2000); quiet.unref?.(); };
  function open() {
    if (closed) return;
    const current = plain ? net.connect({ host, port }) : tls.connect({ host, port, servername: host });
    const read = createReader((head, body, cut) => {
      const kind = head >> 4;
      if (kind === 2) {
        if (body[1] !== 0) throw new Error('recusado');
        ready = true; wait = 1000;
        for (const topic of topics) subscribe(topic);
        beat = setInterval(() => send(Buffer.from([0xc0, 0])), KEEP_ALIVE_S * 500);
        beat.unref?.();
        onState(true);
      } else if (kind === 3) {
        const size = body.readUInt16BE(0), topic = body.toString('utf8', 2, 2 + size);
        let at = 2 + size;
        if (head & 6) { send(packet(0x40, body.subarray(at, at + 2))); at += 2; }
        if (!cut) onMessage(topic, Buffer.from(body.subarray(at)), Boolean(head & 1));
      }
    });
    socket = current;
    current.setNoDelay(true);
    alive();
    current.once(plain ? 'connect' : 'secureConnect', () => {
      send(packet(0x10, Buffer.concat([text('MQTT'), Buffer.from([4, 2, 0, KEEP_ALIVE_S]), text(randomBytes(11).toString('hex'))])));
    });
    current.on('data', chunk => {
      if (current !== socket) return;
      alive();
      try { read(chunk); } catch { down(); }
    });
    current.on('error', () => {});
    current.once('close', () => { if (current === socket) down(); });
  }
  open();
  return {
    get ready() { return ready; },
    subscribe(topic) { if (topics.has(topic)) return; topics.add(topic); subscribe(topic); },
    unsubscribe(topic) { if (topics.delete(topic) && ready) send(packet(0xa2, Buffer.concat([id(), text(topic)]))); },
    publish(topic, data, retain = false) { if (ready) send(packet(0x32 | (retain ? 1 : 0), Buffer.concat([text(topic), id(), data]))); return ready; },
    close() { closed = true; clearTimeout(retry); if (ready) send(Buffer.from([0xe0, 0])); const last = socket; down(); last?.end?.(); },
  };
}

module.exports = { connectBroker, createReader, packet, text };
