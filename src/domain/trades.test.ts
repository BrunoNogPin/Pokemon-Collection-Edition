import { afterEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const load = createRequire(import.meta.url);
const { createService } = load('../../electron/trade/service.cjs');
const { connectBroker, createReader, packet, text } = load('../../electron/trade/mqtt.cjs');
const identity = load('../../electron/trade/identity.cjs');

const matches = (filter: string, topic: string) => { const a = filter.split('/'), b = topic.split('/'); return a.length === b.length && a.every((part, i) => part === '+' || part === b[i]); };
/** Retransmissor mínimo, só para os testes. */
async function openBroker() {
  const clients = new Map<net.Socket, Set<string>>();
  const kept = new Map<string, Buffer>();
  let silent: ((topic: string) => boolean) | null = null;
  const server = net.createServer(socket => {
    clients.set(socket, new Set());
    socket.on('error', () => {});
    socket.on('close', () => clients.delete(socket));
    const deliver = (to: net.Socket, topic: string, data: Buffer, retain: boolean) => to.write(packet(0x30 | (retain ? 1 : 0), Buffer.concat([text(topic), data])));
    socket.on('data', createReader((head: number, body: Buffer, cut?: boolean) => {
        if (cut) return;
        const kind = head >> 4;
        if (kind === 1) socket.write(Buffer.from([0x20, 2, 0, 0]));
        if (kind === 8) {
          const filter = body.toString('utf8', 4, 4 + body.readUInt16BE(2));
          clients.get(socket)?.add(filter);
          socket.write(Buffer.from([0x90, 3, body[0], body[1], 1]));
          for (const [topic, data] of kept) if (matches(filter, topic)) deliver(socket, topic, data, true);
        }
        if (kind === 3) {
          const size = body.readUInt16BE(0), topic = body.toString('utf8', 2, 2 + size), data = Buffer.from(body.subarray(4 + size));
          socket.write(Buffer.from([0x40, 2, body[2 + size], body[3 + size]]));
          if (silent?.(topic)) return;
          if (head & 1) { if (data.length > 0) kept.set(topic, data); else kept.delete(topic); }
          for (const [client, filters] of clients) if ([...filters].some(filter => matches(filter, topic))) deliver(client, topic, data, false);
        }
    }));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  return {
    port: (server.address() as net.AddressInfo).port, kept, lose: (rule: typeof silent) => { silent = rule; },
    close: () => { for (const client of clients.keys()) client.destroy(); server.close(); },
  };
}

interface Kept { data: string; context: string }
const mon = (kept: Kept) => { const [name, species, level] = kept.data.split('-'); return { name, nickname: name, species: Number(species), level: Number(level), shiny: false, egg: name === 'ovo', form: null, gender: 0, item: null }; };
/** Caixas de mentira: cada Pokémon é "nome-espécie-nível". */
function openVault(names: string[]) {
  const box: (Kept | null)[] = names.map(data => ({ data, context: 'Gen7' }));
  return {
    box, names: () => box.filter(entry => entry !== null).map(entry => entry.data.split('-')[0]).sort(),
    peek: async (slot: { index: number }) => { const at = box[slot.index]; return at ? { ok: true, ...at, mon: mon(at) } : { ok: false, error: 'CHANGED' }; },
    take: async (slot: { index: number }, wanted: Kept) => { if (box[slot.index]?.data !== wanted.data) return { ok: false, error: 'CHANGED' }; box[slot.index] = null; return { ok: true }; },
    put: async (pokemon: Kept, slot: { index: number } | null, again: boolean) => {
      const { data, context } = pokemon;
      let at = again ? box.findIndex(entry => entry?.data === data) : -1;
      if (at < 0) { at = slot && !box[slot.index] ? slot.index : [...box, null].findIndex(entry => !entry); box[at] = { data, context }; }
      return { ok: true, mon: mon({ data, context }), box: 0, index: at };
    },
    look: async (pokemon: Kept) => (pokemon.data.startsWith('falso') ? { ok: false, error: 'BAD_POKEMON' } : { ok: true, mon: mon(pokemon) }),
  };
}

const open: { stop: () => void }[] = [];
const folders: string[] = [];
const times = { beacon: 60, pair: 400, cancel: 80, answer: 500 };
function launcher(broker: { port: number }, names: string[], file = '') {
  if (!file) { const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'trocas-')); folders.push(folder); file = path.join(folder, 'trocas.json'); }
  const vault = openVault(names);
  const start = () => {
    const service = createService({ file, vault, onChange: () => {}, onBoxes: () => {}, onNotice: () => {}, brokers: [{ host: '127.0.0.1', port: broker.port, plain: true }], space: 'teste', times });
    open.push(service);
    return service;
  };
  return { file, vault, start };
}
const until = async (check: () => boolean, label = '') => { for (let i = 0; i < 300; i++) { if (check()) return; await new Promise(done => setTimeout(done, 10)); } throw new Error(`não aconteceu: ${label || check.toString()}`); };
async function pair(broker: { port: number }, left: string[], right: string[]) {
  const [a, b] = [launcher(broker, left), launcher(broker, right)];
  const [x, y] = [a.start(), b.start()];
  await x.ask('name', { name: 'Ana' }); await y.ask('name', { name: 'Beto' });
  await x.ask('online', { on: true }); await y.ask('online', { on: true });
  await until(() => x.view().connected && y.view().connected, 'conectar');
  await new Promise(done => setTimeout(done, 450)); // os cartões saem depois que a ligação assenta
  return { a, b, x, y };
}
async function meet(x: any, y: any) {
  expect((await x.ask('call', { code: y.view().code })).error).toBeNull();
  await until(() => y.view().invites.length === 1, 'convite');
  await y.ask('answer', { id: y.view().invites[0].id, yes: true });
  await until(() => x.view().room && y.view().room, 'sala');
}
const slot = (index: number) => ({ slot: { box: 0, index } });

afterEach(() => { for (const service of open.splice(0)) service.stop(); for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true, force: true }); });

describe('chaves e recados', () => {
  it('só o destinatário lê, e o código sai das chaves', () => {
    const [ana, beto, outro] = [identity.createKeys(), identity.createKeys(), identity.createKeys()];
    const sealed = identity.seal(ana, identity.card(beto), { oi: 1 });
    expect(identity.open(beto, sealed)).toMatchObject({ message: { oi: 1 }, from: { code: identity.codeOf(identity.card(ana)) } });
    expect(identity.open(outro, sealed)).toBeNull();
    // Trocar o remetente do recado o estraga: ninguém fala por outro.
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(sealed.toString()), f: identity.card(outro) }));
    expect(identity.open(beto, forged)).toBeNull();
    const signed = JSON.parse(identity.sign(ana, { a: 1 }).toString());
    expect(identity.verify(Buffer.from(JSON.stringify({ ...signed, m: '{"a":2}' })))).toBeNull();
  });
});

describe('troca com um amigo', () => {
  it('acha pelo código, mostra os dois e troca só com as duas confirmações', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['kadabra-64-30', 'pidgey-16-5'], ['haunter-93-31']);
    await meet(x, y);
    expect(x.view().room.name).toBe('Beto');
    await x.ask('offer', slot(0)); await y.ask('offer', slot(0));
    await until(() => x.view().room.theirs && y.view().room.theirs, 'ofertas');
    expect(y.view().room.theirs.species).toBe(64);
    await x.ask('ready', { on: true });
    await new Promise(done => setTimeout(done, 60));
    expect(a.vault.names()).toEqual(['kadabra', 'pidgey']);
    await y.ask('ready', { on: true });
    await until(() => x.view().history.length === 1 && y.view().history.length === 1, 'troca');
    expect(a.vault.names()).toEqual(['haunter', 'pidgey']);
    expect(b.vault.names()).toEqual(['kadabra']);
    expect(x.view().pending).toEqual([]);
    await until(() => ![...broker.kept.keys()].some(topic => topic.includes('/c/')), 'limpar o retransmissor');
    // A sala continua: dá para trocar de novo.
    expect(x.view().room).toMatchObject({ mine: null, theirs: null, ready: false });
    broker.close();
  });

  it('mudar o Pokémon depois de o outro confirmar desfaz a confirmação', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['mewtwo-150-70', 'magikarp-129-1'], ['haunter-93-31']);
    await meet(x, y);
    await x.ask('offer', slot(0)); await y.ask('offer', slot(0));
    await until(() => y.view().room.theirs !== null && x.view().room.theirs !== null, 'ofertas');
    await y.ask('ready', { on: true });
    await until(() => x.view().room.theirsReady, 'pronto');
    await x.ask('offer', slot(1));
    await x.ask('ready', { on: true });
    await until(() => y.view().room.theirs?.species === 129, 'nova oferta');
    await new Promise(done => setTimeout(done, 100));
    expect(b.vault.names()).toEqual(['haunter']);
    expect(a.vault.names()).toEqual(['magikarp', 'mewtwo']);
    expect(y.view().room.ready).toBe(false);
    broker.close();
  });

  it('caiu no meio: a resposta perdida chega quando a pessoa volta, sem perder ninguém', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['kadabra-64-30'], ['haunter-93-31']);
    await meet(x, y);
    await x.ask('offer', slot(0)); await y.ask('offer', slot(0));
    await until(() => x.view().room.theirs && y.view().room.theirs, 'ofertas');
    const xDecides = x.view().code < y.view().code;
    const [decider, other, given, dw, ow] = xDecides ? [x, y, 'kadabra', a, b] : [y, x, 'haunter', b, a];
    // A resposta de quem decide se perde.
    broker.lose(topic => topic.startsWith(`teste/c/${other.view().code}/`));
    await x.ask('ready', { on: true }); await y.ask('ready', { on: true });
    await until(() => decider.view().history.length === 1, 'decidir');
    expect(ow.vault.names()).toEqual([]);
    expect(other.view().pending).toMatchObject([{ state: 'sent' }]);
    other.stop(); decider.stop();
    broker.lose(null);
    const again = ow.start(); dw.start();
    await until(() => again.view().history.length === 1, 'terminar depois');
    expect(ow.vault.names()).toEqual([given]);
    broker.close();
  });
});

describe('troca surpresa', () => {
  it('junta duas pessoas esperando, sem mostrar nada antes', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['pidgey-16-5'], ['rattata-19-4']);
    await x.ask('wonder', slot(0));
    expect(x.view().wonder.mon.species).toBe(16);
    await new Promise(done => setTimeout(done, 150));
    expect(a.vault.names()).toEqual(['pidgey']); // esperando, ele continua na caixa
    await y.ask('wonder', slot(0));
    await until(() => x.view().history.length === 1 && y.view().history.length === 1, 'surpresa');
    expect([a.vault.names(), b.vault.names()]).toEqual([['rattata'], ['pidgey']]);
    expect(x.view().wonder).toBeNull();
    expect(JSON.stringify(x.view().history[0])).not.toContain(y.view().code);
    broker.close();
  });

  it('três pessoas: uma dupla troca e a terceira segue esperando', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['pidgey-16-5'], ['rattata-19-4']);
    const c = launcher(broker, ['zubat-41-6']);
    const z = c.start();
    await z.ask('online', { on: true });
    await until(() => z.view().connected, 'conectar');
    await Promise.all([x, y, z].map(service => service.ask('wonder', slot(0))));
    await until(() => [x, y, z].filter(service => service.view().history.length === 1).length === 2, 'dupla');
    await new Promise(done => setTimeout(done, 300));
    expect([...a.vault.names(), ...b.vault.names(), ...c.vault.names()].sort()).toEqual(['pidgey', 'rattata', 'zubat']);
    expect([x, y, z].filter(service => service.view().wonder)).toHaveLength(1);
    broker.close();
  });
});

describe('GTS', () => {
  it('oferta à vista de todos, aceita só o que foi pedido e espera o dono voltar', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['eevee-133-10'], ['pidgey-16-5', 'ditto-132-20', 'ditto2-132-40']);
    expect((await x.ask('deposit', { ...slot(0), want: { species: 132, minLevel: 30 } })).error).toBeNull();
    expect(a.vault.names()).toEqual([]);
    x.stop(); // o dono sai: a oferta continua lá
    await y.ask('browse', { on: true });
    await until(() => y.view().offers.length === 1, 'oferta');
    const [offer] = y.view().offers;
    expect(offer).toMatchObject({ mon: { species: 133 }, want: { species: 132, minLevel: 30 } });
    expect((await y.ask('propose', { id: offer.id, ...slot(0) })).error).toBe('NOT_WANTED');
    expect((await y.ask('propose', { id: offer.id, ...slot(1) })).error).toBe('NOT_WANTED');
    expect((await y.ask('propose', { id: offer.id, ...slot(2) })).error).toBeNull();
    expect(y.view().pending).toMatchObject([{ kind: 'gts', state: 'sent' }]);
    const back = a.start();
    await until(() => back.view().history.length === 1 && y.view().history.length === 1, 'troca do GTS');
    expect(a.vault.names()).toEqual(['ditto2']);
    expect(b.vault.names()).toEqual(['ditto', 'eevee', 'pidgey']);
    await until(() => y.view().offers.length === 0, 'oferta sai');
    broker.close();
  });

  it('dá para retirar a oferta e desistir de uma proposta', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['eevee-133-10'], ['ditto-132-20']);
    await x.ask('deposit', { ...slot(0), want: { species: 132 } });
    await y.ask('browse', { on: true });
    await until(() => y.view().offers.length === 1, 'oferta');
    const offer = y.view().offers[0];
    x.stop();
    await y.ask('propose', { id: offer.id, ...slot(0) });
    await y.ask('withdraw', { id: y.view().pending[0].id });
    await until(() => y.view().pending.length === 0, 'desistir');
    expect(b.vault.names()).toEqual(['ditto']);
    const back = a.start();
    await until(() => back.view().connected, 'voltar');
    await back.ask('withdraw', { id: offer.id });
    expect(a.vault.names()).toEqual(['eevee']);
    await until(() => !broker.kept.has(`teste/g/${offer.id}`), 'sair do ar');
    broker.close();
  });

  it('Pokémon adulterado é recusado e o de quem o mandou volta', async () => {
    const broker = await openBroker();
    const { a, b, x, y } = await pair(broker, ['eevee-133-10'], ['falso-132-20']);
    await x.ask('deposit', { ...slot(0), want: { species: 132 } });
    await y.ask('browse', { on: true });
    await until(() => y.view().offers.length === 1, 'oferta');
    await y.ask('propose', { id: y.view().offers[0].id, ...slot(0) });
    await until(() => y.view().pending.length === 0, 'recusa');
    expect(b.vault.names()).toEqual(['falso']);
    expect(x.view().pending).toMatchObject([{ state: 'listed' }]);
    expect(a.vault.names()).toEqual([]);
    broker.close();
  });
});

describe('diário', () => {
  it('desfaz o que não chegou a sair e termina o que já estava decidido', async () => {
    const broker = await openBroker();
    const one = launcher(broker, ['pidgey-16-5']);
    const base = { version: 1, keys: identity.createKeys(), online: false, name: '', friends: [], history: [], owed: [] };
    const kept = { data: 'abra-63-8', context: 'Gen7', mon: { species: 63 }, slot: { box: 0, index: 3 } };
    fs.writeFileSync(one.file, JSON.stringify({ ...base, trades: [
      { id: 'a', kind: 'friend', state: 'held', mine: kept },
      { id: 'b', kind: 'friend', state: 'holding', mine: { data: 'pidgey-16-5', context: 'Gen7', mon: {}, slot: { box: 0, index: 0 } } },
      { id: 'c', kind: 'gts', state: 'received', mine: { ...kept, data: 'gone-1-1' }, theirs: { data: 'ditto-132-20', context: 'Gen7' } },
    ] }));
    const service = one.start();
    await until(() => service.view().pending.length === 0, 'recuperar');
    expect(one.vault.names()).toEqual(['abra', 'ditto', 'pidgey']);
    fs.writeFileSync(one.file, '{"versão');
    expect(() => one.start()).toThrow();
    broker.close();
  });
});

describe('falhas e má-fé', () => {
  const base = () => ({ version: 1, keys: identity.createKeys(), online: false, name: '', friends: [], history: [], owed: [], trades: [] });
  const kept = (data: string) => ({ data, context: 'Gen7', mon: mon({ data, context: 'Gen7' }), slot: { box: 0, index: 0 } });
  /** O outro lado, escrito à mão: manda o que quiser. */
  function stranger(broker: { port: number }, keys: any, heard: (message: any) => void = () => {}) {
    const me = identity.codeOf(identity.card(keys));
    const link = connectBroker({ host: '127.0.0.1', port: broker.port, plain: true }, { onState: () => {}, onMessage: (_topic: string, data: Buffer) => { const read = data.length && identity.open(keys, data); if (read) heard(read); } });
    link.subscribe(`teste/c/${me}/+`);
    link.subscribe(`teste/in/${me}`);
    open.push({ stop: () => link.close() });
    return { me, link, letter: (peer: any, message: any) => link.publish(`teste/c/${peer.code}/${message.id}`, identity.seal(keys, peer, { ...message, at: Date.now() }), true) };
  }
  const id = 'ab'.repeat(12);
  const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

  it('a caixa gravou mas a resposta falhou: o Pokémon volta', async () => {
    const broker = await openBroker();
    const one = launcher(broker, ['mew-151-30']);
    const { take } = one.vault;
    one.vault.take = async (from, wanted) => { await take(from, wanted); return { ok: false, error: 'UNEXPECTED' }; };
    const service = one.start();
    await service.ask('online', { on: true });
    await until(() => service.view().connected, 'conectar');
    expect((await service.ask('deposit', { ...slot(0), want: { species: 132 } })).error).toBe('UNEXPECTED');
    expect(one.vault.names()).toEqual(['mew']);
    expect(service.view().pending).toEqual([]);
    broker.close();
  });

  it('fechou enquanto desistia: ao reabrir, ele volta para a caixa', async () => {
    const broker = await openBroker();
    const one = launcher(broker, []);
    const peer = { ...identity.card(identity.createKeys()), code: '1'.repeat(16) };
    fs.writeFileSync(one.file, JSON.stringify({ ...base(), trades: [
      { id, kind: 'gts', role: 'B', state: 'sent', cancelling: true, peer, mine: kept('eevee-133-10') },
      { id: 'cd'.repeat(12), kind: 'wonder', role: 'B', state: 'sent', peer, mine: kept('zubat-41-6') },
    ] }));
    const service = one.start();
    await until(() => service.view().pending.length === 0, 'voltar');
    expect(one.vault.names()).toEqual(['eevee', 'zubat']);
    broker.close();
  });

  it('no GTS, quem manda outro no lugar do anunciado não leva a troca', async () => {
    const broker = await openBroker();
    const one = launcher(broker, ['ditto-132-20']);
    const service = one.start();
    await service.ask('online', { on: true });
    const keys = identity.createKeys();
    const other = stranger(broker, keys, ({ from, message }) => { if (message.kind === 'commit') other.letter(from, { kind: 'accept', id: message.id, data: 'magikarp-129-1', context: 'Gen7' }); });
    await until(() => service.view().connected && other.link.ready, 'conectar');
    other.link.publish(`teste/g/${id}`, identity.sign(keys, { id, at: Date.now(), mon: { species: 150, level: 100, shiny: false, form: null, gender: 0, item: null }, want: { species: 132 } }), true);
    await service.ask('browse', { on: true });
    await until(() => service.view().offers.length === 1, 'oferta');
    expect((await service.ask('propose', { id, ...slot(0) })).error).toBeNull();
    await until(() => service.view().pending.length === 0, 'recusar');
    expect(one.vault.names()).toEqual(['ditto']);
    expect(service.view().history).toEqual([]);
    broker.close();
  });

  it('a decisão que chega depois da desistência é conferida, e só é agradecida se ficou guardada', async () => {
    const broker = await openBroker();
    const one = launcher(broker, []);
    const thanked: string[] = [];
    const keys = identity.createKeys();
    const other = stranger(broker, keys, ({ message }) => { if (message.kind === 'ack') thanked.push(message.id); });
    const mine = base(), [good, bad, unknown] = [id, 'cd'.repeat(12), 'ef'.repeat(12)];
    const late = { kind: 'wonder', peer: { ...identity.card(keys), code: other.me }, mon: {} };
    fs.writeFileSync(one.file, JSON.stringify({ ...mine, online: true, cancelled: [{ ...late, id: good }, { ...late, id: bad }] }));
    let fails = 1;
    const { put } = one.vault;
    one.vault.put = async (...given) => (fails-- > 0 ? Promise.reject(new Error('disco')) : put(...given));
    const service = one.start(), peer = { ...identity.card(mine.keys), code: service.view().code };
    await until(() => service.view().connected && other.link.ready, 'conectar');
    await pause(100);
    other.letter(peer, { kind: 'accept', id: unknown, data: 'abra-63-8', context: 'Gen7' });
    other.letter(peer, { kind: 'accept', id: bad, data: 'falso-1-1', context: 'Gen7' });
    other.letter(peer, { kind: 'accept', id: good, data: 'pidgey-16-5', context: 'Gen7' });
    await until(() => thanked.includes(good) && thanked.includes(bad), 'agradecer');
    await pause(100);
    expect(one.vault.names()).toEqual(['pidgey']);
    expect(thanked).not.toContain(unknown);
    broker.close();
  });

  it('um recado enorme é pulado sem derrubar a ligação', () => {
    const seen: [string, boolean][] = [];
    const read = createReader((_head: number, body: Buffer, cut?: boolean) => seen.push([body.toString('utf8', 2, 2 + body.readUInt16BE(0)), Boolean(cut)]));
    const all = Buffer.concat([['a', 5], ['b', 300 * 1024], ['c', 5]].map(([name, size]) => packet(0x33, Buffer.concat([text(name), Buffer.from([0, 7]), Buffer.alloc(size as number)]))));
    for (let at = 0; at < all.length; at += 1000) read(all.subarray(at, at + 1000));
    expect(seen).toEqual([['a', false], ['b', true], ['c', false]]);
  });

  it('uma chave escrita de outro jeito não serve para tentar outro código de amigo', async () => {
    const card = identity.card(identity.createKeys());
    const odd = Buffer.from(JSON.stringify({ ...JSON.parse(identity.sign(identity.createKeys(), {}).toString()), f: { ...card, b: `${card.b} ` } }));
    expect(identity.verify(odd)).toBeNull();
    expect(identity.codeOf(card)).toMatch(/^\d{16}$/);
  });
});
