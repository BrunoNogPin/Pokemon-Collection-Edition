// Trocas entre launchers: com um amigo, surpresa (Wonder Trade) e pedidos (GTS).
//
// Um Pokémon só é trocado depois de sair da caixa para o cofre (o diário em disco). De cada par, um lado decide:
//   B entrega: guarda o seu no cofre e manda uma cópia a A ("commit").
//   A decide:  guarda o seu, anota que recebeu o de B e responde com o seu ("accept"), ou recusa ("refuse").
//   B recebe a resposta: fica com o de A, ou tira o seu do cofre.
// Os recados de decisão ficam guardados no retransmissor e no diário: se alguém cair no meio, a troca termina quando voltar.
// Uma queda pode, no pior caso, duplicar um Pokémon; nunca apagar.
const { randomBytes, createHash } = require('node:crypto');
const identity = require('./identity.cjs');

const VERSION = 1;
const DAY = 24 * 3600_000;
const OFFER_DAYS = 30;
const MOST_OFFERS = 10;
const HISTORY = 40;
const DONE = 400;     // trocas terminadas que ainda reconhecemos
const CANCELLED = 60; // desistências em que uma decisão atrasada ainda vale
const TRIES = 5;
const BEACON_MS = 5000;
const PAIR_MS = 12_000;
const ANSWER_MS = 30_000;
const CANCEL_MS = 6000;
const NAME_MAX = 12;
const DATA_MAX = 4000;
const isId = value => typeof value === 'string' && /^[0-9a-f]{24}$/.test(value);
const newId = () => randomBytes(12).toString('hex');
const isPokemon = value => typeof value?.data === 'string' && value.data.length < DATA_MAX && typeof value?.context === 'string' && value.context.length < 12;
const print = pokemon => createHash('sha256').update(`${pokemon.context}|${pokemon.data}`).digest('hex');
const cleanName = value => String(value ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, NAME_MAX);
const whole = (value, least, most) => (Number.isInteger(value) && value >= least && value <= most ? value : null);

/** O que o GTS pede. Fora do esperado: null. */
function cleanWant(want) {
  const species = whole(want?.species, 1, 1025);
  if (!species) return null;
  return { species, minLevel: whole(want.minLevel, 1, 100) ?? 1, shiny: want.shiny === true };
}
const fits = (mon, want) => mon.species === want.species && mon.level >= want.minLevel && (!want.shiny || mon.shiny) && !mon.egg;
/** O que todos veem de uma oferta. */
function publicMon(mon) {
  const species = whole(mon?.species, 1, 1025), level = whole(mon?.level, 1, 100);
  if (!species || !level) return null;
  const word = value => (typeof value === 'string' && value.length < 40 ? value : null);
  return { species, level, shiny: mon.shiny === true, form: word(mon.form), gender: whole(mon.gender, 0, 2) ?? 2, item: word(mon.item) };
}

/**
 * link: { publish(topic, data, retain), subscribe, unsubscribe, get ready }.
 * vault: { peek(slot), take(slot, data), put(pokemon, slot|null, again), look(pokemon) }, que mexe nas caixas do launcher.
 * store: { load(), save(state) }. onChange: algo mudou na tela. boxes: chamado quando as caixas mudaram.
 */
function createTrades({ vault: boxes, store, space, onChange = () => {}, onBoxes = () => {}, onNotice = () => {}, now = Date.now, times = {} }) {
  const wait = { beacon: BEACON_MS, pair: PAIR_MS, answer: ANSWER_MS, cancel: CANCEL_MS, ...times };
  const loaded = store.load();
  const state = loaded?.version === VERSION ? loaded : { version: VERSION, keys: identity.createKeys(), online: false, name: '', friends: [], trades: [], history: [], owed: [] };
  const me = identity.codeOf(identity.card(state.keys));
  let link = null;
  let room = null;    // { id, peer, name, open, mine, theirs, ready, theirsReady }
  let invites = [];   // { id, peer, name, at }
  let calling = null; // convite que mandamos
  let wonder = null;  // { slot, mon, partner: { id, peer, at }, skip: Map }
  let browsing = false;
  const offers = new Map();
  let notice = null;
  let work = Promise.resolve();
  const timers = new Set();

  /** As caixas: uma falha do leitor é uma resposta como outra, nunca uma exceção no meio de uma troca. */
  const vault = Object.fromEntries(['peek', 'take', 'put', 'look'].map(name => [name, async (...given) => { try { return await boxes[name](...given) ?? { ok: false }; } catch (error) { console.error('[trocas]', name, error); return { ok: false }; } }]));
  const save = () => store.save(state);
  const changed = () => onChange(view());
  const tell = (key, extra = {}) => { notice = { key, at: now(), ...extra }; onNotice(notice); };
  /** Uma coisa de cada vez: dois recados juntos não podem mexer no mesmo Pokémon. */
  const alone = run => { const result = work.then(run); work = result.catch(error => { console.error('[trocas]', error); }); return result; };
  const later = (ms, run) => { const timer = setTimeout(() => { timers.delete(timer); void alone(run); }, ms); timer.unref?.(); timers.add(timer); return timer; };

  const topic = (...parts) => [space, ...parts].join('/');
  const whisper = (peer, message) => link?.publish(topic('in', peer.code), identity.seal(state.keys, peer, { ...message, at: now() }), false);
  const letter = (peer, message) => link?.publish(topic('c', peer.code, message.id), identity.seal(state.keys, peer, { ...message, at: now() }), true);
  /** Tira uma oferta do ar, agora e de novo na próxima ligação: um dos retransmissores podia estar fora. */
  const unlist = id => { state.gone = [id, ...state.gone ?? []].slice(0, 60); save(); clear('g', id); offers.delete(id); };
  const clear = (...parts) => link?.publish(topic(...parts), Buffer.alloc(0), true);

  // ---------------------------------------------------------------- o cofre
  const find = id => state.trades.find(trade => trade.id === id);
  /** Tira da caixa e põe no cofre. Anota antes: se cair no meio, o recover desfaz. */
  async function hold(trade, slot, expected) {
    const found = await vault.peek(slot);
    if (!found?.ok) return found?.error ?? 'CHANGED';
    if (expected && print(found) !== expected) return 'CHANGED';
    trade.mine = { data: found.data, context: found.context, mon: found.mon, slot };
    trade.state = 'holding';
    trade.at = now();
    state.trades.push(trade);
    save();
    const taken = await vault.take(slot, trade.mine);
    if (!taken.ok) {
      // CHANGED: não saiu. Outra falha pode ter vindo depois de gravar: aí a única cópia é a nossa.
      const still = taken.error === 'CHANGED' ? null : await vault.peek(slot);
      if (!still || (still.ok && print(still) === print(trade.mine))) drop(trade); else await giveBack(trade, null, true);
      return taken.error ?? 'UNEXPECTED';
    }
    trade.state = 'held';
    save();
    onBoxes();
    return null;
  }
  /** Terminou: se a decisão chegar de novo, é só agradecer. */
  const finish = id => { state.done = [id, ...(state.done ?? []).filter(entry => entry !== id)].slice(0, DONE); };
  /** Uma troca já mandada que voltou: se o outro lado tinha decidido antes, o Pokémon dele ainda é nosso. */
  const undo = trade => { state.cancelled = [...(state.cancelled ?? []), { id: trade.id, kind: trade.kind, peer: trade.peer, mon: trade.mine.mon, wants: trade.extra?.wants, wanted: trade.wanted }].slice(-CANCELLED); };
  /** O que chegou é o combinado? Na surpresa, qualquer um é. */
  const agreed = ({ kind, wants, wanted }, message, mon) => (kind === 'friend' ? print(message) === wants
    : kind !== 'gts' || (!mon.egg && ['species', 'level', 'shiny', 'form', 'gender'].every(key => publicMon(mon)?.[key] === wanted?.[key])));
  const drop = trade => { state.trades = state.trades.filter(entry => entry !== trade); save(); };
  async function giveBack(trade, why, again = false) {
    trade.state = 'returning';
    trade.why = why;
    save();
    const placed = await vault.put(trade.mine, trade.mine.slot, again);
    if (!placed?.ok) { tell('tradeStuck'); return; }
    drop(trade);
    onBoxes();
    if (why) tell(why, { mon: trade.mine.mon });
    changed();
  }
  async function keep(trade, again = false) {
    const placed = await vault.put(trade.theirs, trade.kind === 'friend' ? trade.mine.slot : null, again);
    if (!placed?.ok) { tell('tradeStuck'); return; }
    state.history = [{ kind: trade.kind, at: now(), sent: trade.mine.mon, got: placed.mon, name: trade.name ?? null }, ...state.history].slice(0, HISTORY);
    drop(trade);
    onBoxes();
    tell('tradeDone', { mon: placed.mon, sent: trade.mine.mon, place: placed.box });
    changed();
  }

  /** Depois de fechar no meio: termina o que já estava decidido e desfaz o que não chegou a sair. */
  async function recover() {
    for (const trade of [...state.trades]) {
      if (trade.state === 'holding') {
        const still = await vault.peek(trade.mine.slot);
        if (still?.ok && print(still) === print(trade.mine)) drop(trade); else await giveBack(trade, null, true);
      } else if (trade.state === 'held') await giveBack(trade, null, true);
      else if (trade.state === 'returning') await giveBack(trade, trade.why, true);
      else if (trade.state === 'received') await keep(trade, true);
      else if (trade.state === 'sent' && (trade.cancelling || trade.kind === 'wonder')) {
        // O prazo se perdeu ao fechar. Ele volta para a caixa, sem recomeçar a surpresa sozinho.
        const cancelling = trade.cancelling;
        Object.assign(trade, { cancelling: false, again: false, stopped: true });
        if (cancelling) cancel(trade, wait.cancel * 2); else answerBy(trade);
      }
    }
  }

  // ------------------------------------------------------------ quem decide (A)
  /** Entrega o nosso e fica com o deles. A anotação é o ponto sem volta; o "accept" é repetido até B confirmar. */
  async function accept(trade, peer, theirs, id) {
    trade.theirs = { data: theirs.data, context: theirs.context };
    trade.state = 'received';
    state.owed.push({ id, peer, data: trade.mine.data, context: trade.mine.context, at: now() });
    save();
    letter(peer, { kind: 'accept', id, data: trade.mine.data, context: trade.mine.context });
    clear('c', me, id);
    await keep(trade);
  }
  const refuse = (peer, id, why) => { letter(peer, { kind: 'refuse', id, why }); clear('c', me, id); };

  async function decide(from, message) {
    const { id } = message;
    const owed = state.owed.find(entry => entry.id === id);
    if (owed) { letter(owed.peer, { kind: 'accept', id, data: owed.data, context: owed.context }); clear('c', me, id); return; }
    if (state.done?.includes(id)) { clear('c', me, id); return; }
    if (!isPokemon(message)) { refuse(from, id, 'tradeRefused'); return; }
    const seen = await vault.look(message);
    if (!seen?.ok) { refuse(from, id, 'tradeRefused'); return; }
    if (message.type === 'friend') {
      const fair = room?.open && room.peer.code === from.code && room.ready && room.mine && room.theirs && isId(message.turn) && tradeId(message.turn) === id
        && print(message) === print(room.theirs) && message.wants === print(room.mine);
      if (!fair) { refuse(from, id, 'tradeChanged'); return; }
      const trade = { id, kind: 'friend', role: 'A', peer: from, name: room.name };
      const { mine } = room;
      const error = await hold(trade, mine.slot, print(mine));
      if (error) { refuse(from, id, 'tradeChanged'); resetRoom(); tell('tradeChanged'); changed(); return; }
      resetRoom();
      await accept(trade, from, message, id);
    } else if (message.type === 'wonder') {
      if (wonder?.partner?.id !== id || wonder.partner.peer.code !== from.code) { refuse(from, id, null); return; }
      const trade = { id, kind: 'wonder', role: 'A', peer: from };
      const { slot, print: expected } = wonder;
      const error = await hold(trade, slot, expected);
      wonder = null;
      if (error) { refuse(from, id, null); tell('tradeChanged'); changed(); return; }
      await accept(trade, from, message, id);
    } else if (message.type === 'gts') {
      const trade = state.trades.find(entry => entry.kind === 'gts' && entry.state === 'listed' && entry.id === message.offer);
      if (!trade) { refuse(from, id, 'gtsGone'); return; }
      if (!fits(seen.mon, trade.want)) { refuse(from, id, 'tradeRefused'); return; }
      unlist(trade.id);
      await accept(trade, from, message, id);
    } else refuse(from, id, 'tradeRefused');
  }

  // ---------------------------------------------------------- quem entrega (B)
  async function commit(trade, slot, expected, extra = {}) {
    const error = await hold(trade, slot, expected);
    if (error) return error;
    trade.state = 'sent';
    trade.extra = extra;
    save();
    resend(trade);
    return null;
  }
  const resend = trade => letter(trade.peer, { kind: 'commit', id: trade.id, type: trade.kind, data: trade.mine.data, context: trade.mine.context, ...trade.extra });

  const tryAgain = (from, message) => { message.tries = (message.tries ?? 0) + 1; if (message.tries <= TRIES) later(wait.cancel, () => answered(from, message)); };

  async function answered(from, message) {
    const trade = find(message.id);
    const thanks = () => { clear('c', me, message.id); whisper(from, { kind: 'ack', id: message.id }); };
    if (!trade) {
      // Cancelamos, mas a decisão já tinha sido tomada: o que mandaram é nosso.
      const late = state.cancelled?.find(entry => entry.id === message.id && entry.peer.code === from.code);
      if (message.kind !== 'accept') { clear('c', me, message.id); return; }
      if (!late) { if (state.done?.includes(message.id)) thanks(); return; } // sem saber dela, não agradecemos: o outro lado apagaria a única cópia
      const seen = isPokemon(message) ? await vault.look(message) : { ok: false, error: 'BAD_POKEMON' };
      const isRight = seen.ok && agreed(late, message, seen.mon);
      const placed = isRight ? await vault.put(message, null, true) : null;
      if ((isRight && !placed.ok) || (!seen.ok && seen.error !== 'BAD_POKEMON')) { tryAgain(from, message); return; }
      state.cancelled = state.cancelled.filter(entry => entry !== late);
      finish(message.id);
      save();
      if (placed) { onBoxes(); tell('tradeDone', { mon: placed.mon, sent: late.mon, place: placed.box }); }
      thanks();
      changed();
      return;
    }
    if (trade.state !== 'sent' || trade.peer.code !== from.code) return;
    if (message.kind === 'refuse') {
      clear('c', me, message.id);
      const back = trade.kind === 'wonder' && !trade.stopped ? { slot: trade.mine.slot, expected: print(trade.mine) } : null;
      undo(trade);
      await giveBack(trade, back ? null : ['tradeRefused', 'tradeChanged', 'gtsGone'].includes(message.why) ? message.why : 'tradeRefused');
      if (back) await startWonder(back.slot, back.expected);
      return;
    }
    const seen = isPokemon(message) ? await vault.look(message) : { ok: false, error: 'BAD_POKEMON' };
    if (!seen.ok && seen.error !== 'BAD_POKEMON') { tryAgain(from, message); return; } // o leitor falhou, não o Pokémon
    finish(message.id);
    if (!seen.ok || !agreed({ kind: trade.kind, wants: trade.extra?.wants, wanted: trade.wanted }, message, seen.mon)) { await giveBack(trade, 'tradeRefused'); thanks(); return; }
    trade.theirs = { data: message.data, context: message.context };
    trade.state = 'received';
    save();
    thanks();
    if (trade.kind === 'friend') resetRoom();
    await keep(trade);
  }

  // ----------------------------------------------------------- com um amigo
  function resetRoom() { if (room) room = { ...room, mine: null, theirs: null, ready: false, theirsReady: null }; }
  const knows = code => state.friends.find(friend => friend.code === code);
  /** O código de um amigo com outras chaves: alguém tentando se passar por ele. */
  const isImpostor = peer => { const known = knows(peer.code); return Boolean(known?.s) && (known.s !== peer.s || known.b !== peer.b); };
  function remember(peer, name) {
    const known = knows(peer.code);
    if (known) Object.assign(known, { s: peer.s, b: peer.b, name: name || known.name });
    else state.friends.push({ code: peer.code, s: peer.s, b: peer.b, name });
    save();
  }
  /** O mesmo nos dois lados: a sala, o que cada um pôs na mesa e a vez (cada confirmação tem um número novo, para uma resposta antiga não valer na tentativa seguinte). */
  const tradeId = theirTurn => createHash('sha256').update([room.id, print(room.mine), print(room.theirs), room.turn, theirTurn].sort().join('|')).digest('hex').slice(0, 24);
  /** Os dois confirmaram a mesma troca: o de código maior entrega, o de menor decide. */
  async function maybeSwap() {
    if (!room?.open || !room.ready || !room.mine || !room.theirs || room.theirsReady?.mine !== print(room.theirs) || room.theirsReady?.theirs !== print(room.mine)) return;
    if (me < room.peer.code) return;
    const id = tradeId(room.theirsReady.turn);
    const { mine, theirs, peer, name, turn } = room;
    const error = await commit({ id, kind: 'friend', role: 'B', peer, name }, mine.slot, print(mine), { wants: print(theirs), turn });
    if (error) { resetRoom(); whisper(peer, { kind: 'offer', room: room.id }); tell('tradeChanged'); }
  }

  async function heard(from, message) {
    if (from.code === me || typeof message.kind !== 'string' || isImpostor(from)) return;
    if (message.kind === 'ack') { state.owed = state.owed.filter(entry => { const isPaid = entry.id === message.id && entry.peer.code === from.code; if (isPaid) finish(entry.id); return !isPaid; }); save(); return; }
    if (!(Math.abs(now() - message.at) < DAY)) return; // o relógio de um dos dois pode estar errado
    if (message.kind === 'wonder') { await invitedToWonder(from, message); return; }
    if (!isId(message.room)) return;
    if (message.kind === 'invite') {
      invites = [...invites.filter(entry => entry.peer.code !== from.code), { id: message.room, peer: from, name: cleanName(message.name), at: now() }].slice(-5);
      // Os dois se chamaram ao mesmo tempo: entram na sala de quem tem o código menor.
      if (calling?.code === from.code && from.code < me) await answer(message.room, true);
      else if (!calling || calling.code !== from.code) tell('tradeInvited', { name: cleanName(message.name) });
    } else if (message.kind === 'join' && calling?.id === message.room && calling.code === from.code) {
      room = { id: message.room, peer: from, name: cleanName(message.name), open: true, mine: null, theirs: null, ready: false, theirsReady: null };
      calling = null;
      invites = invites.filter(entry => entry.peer.code !== from.code);
      remember(from, room.name);
    } else if (message.kind === 'no' && calling?.id === message.room && calling.code === from.code) {
      calling = null;
      tell('tradeDeclined');
    } else if (room?.id === message.room && room.peer.code === from.code) {
      if (message.kind === 'leave') { room = null; tell('tradeLeft'); }
      else if (message.kind === 'offer') {
        room = { ...room, theirs: null, ready: false, theirsReady: null };
        if (isPokemon(message)) {
          const seen = await vault.look(message);
          if (seen?.ok) room.theirs = { data: message.data, context: message.context, mon: seen.mon };
        }
      } else if (message.kind === 'ready') {
        room.theirsReady = message.on === true && isId(message.turn) ? { mine: message.mine, theirs: message.theirs, turn: message.turn } : null;
        await maybeSwap();
      }
    }
    changed();
  }
  async function answer(id, yes) {
    const invite = invites.find(entry => entry.id === id);
    if (!invite) return 'GONE';
    invites = invites.filter(entry => entry !== invite);
    if (!yes) { whisper(invite.peer, { kind: 'no', room: id }); return null; }
    leave();
    calling = null;
    room = { id, peer: invite.peer, name: invite.name, open: true, mine: null, theirs: null, ready: false, theirsReady: null };
    remember(invite.peer, invite.name);
    whisper(invite.peer, { kind: 'join', room: id, name: state.name });
    return null;
  }
  function leave() { if (room) whisper(room.peer, { kind: 'leave', room: room.id }); room = null; }

  // ---------------------------------------------------------------- surpresa
  async function startWonder(slot, expected) {
    const found = await vault.peek(slot);
    if (!found?.ok || (expected && print(found) !== expected)) return 'CHANGED';
    if (found.mon.egg) return 'EGG';
    wonder = { slot, mon: found.mon, print: print(found), partner: null, skip: new Map(), since: wonder?.since ?? now() };
    link?.subscribe(topic('w'));
    beacon();
    return null;
  }
  function beacon() {
    if (!wonder || wonder.partner) return;
    link?.publish(topic('w'), identity.sign(state.keys, { at: now() }), false);
  }
  /** Vimos alguém esperando: quem tem o código menor chama. */
  function sighted(from, message) {
    if (!wonder || wonder.partner || from.code === me || !(Math.abs(now() - message.at) < DAY)) return;
    if (from.code < me) { if (!wonder.greeted || now() - wonder.greeted > 1000) { wonder.greeted = now(); beacon(); } return; }
    if ((wonder.skip.get(from.code) ?? 0) > now()) return;
    const id = newId();
    wonder.partner = { id, peer: from, at: now() };
    whisper(from, { kind: 'wonder', id });
    later(wait.pair, () => {
      if (wonder?.partner?.id !== id) return;
      wonder.skip.set(from.code, now() + 30_000);
      wonder.partner = null;
      beacon();
    });
  }
  async function invitedToWonder(from, message) {
    if (!wonder || wonder.partner || !isId(message.id) || find(message.id) || state.done?.includes(message.id) || from.code > me) return;
    const { slot, print: expected } = wonder;
    wonder = null;
    const trade = { id: message.id, kind: 'wonder', role: 'B', peer: from };
    const error = await commit(trade, slot, expected);
    if (error) tell('tradeChanged');
    else { trade.again = true; answerBy(trade); }
    changed();
  }
  /** Na surpresa, quem chamou tem um prazo para responder. */
  const answerBy = trade => later(wait.answer, () => { if (find(trade.id)?.state === 'sent') cancel(trade); });

  // --------------------------------------------------------------------- GTS
  const poster = trade => identity.sign(state.keys, { id: trade.id, mon: publicMon(trade.mine.mon), want: trade.want, at: trade.at });
  function noticed(id, data) {
    if (data.length === 0) { if (offers.delete(id)) changed(); return; }
    const read = identity.verify(data);
    const mon = publicMon(read?.message.mon), want = cleanWant(read?.message.want);
    if (!read || read.message.id !== id || !mon || !want || !(now() - read.message.at < OFFER_DAYS * DAY)) return;
    // Uma oferta é de quem a pôs primeiro.
    if (offers.has(id) && offers.get(id).peer.code !== read.from.code) return;
    if (offers.size > 2000) return;
    offers.set(id, { id, peer: read.from, mon, want, at: read.message.at });
    changed();
  }

  // ---------------------------------------------------------------- recados
  function received(name, data, retained) {
    const parts = name.slice(space.length + 1).split('/');
    void alone(async () => {
      if (parts[0] === 'g' && isId(parts[1])) noticed(parts[1], data);
      else if (data.length === 0) return;
      else if (parts[0] === 'w' && !retained) { const read = identity.verify(data); if (read) sighted(read.from, read.message); }
      else if (parts[0] === 'k' && identity.CODE.test(parts[1])) found(parts[1], identity.verify(data));
      else if (parts[0] === 'in' && parts[1] === me && !retained) { const read = identity.open(state.keys, data); if (read && fresh(data)) await heard(read.from, read.message); }
      else if (parts[0] === 'c' && parts[1] === me && isId(parts[2])) {
        const read = identity.open(state.keys, data);
        if (!read || read.message.id !== parts[2] || !fresh(data)) return;
        if (read.message.kind === 'commit') await decide(read.from, read.message); else await answered(read.from, read.message);
      }
    });
  }
  /** O mesmo recado chega por vários retransmissores. */
  const recent = new Map();
  function fresh(data) {
    const key = createHash('sha1').update(data).digest('hex');
    for (const [old, at] of recent) { if (now() - at < 10 * 60_000) break; recent.delete(old); }
    if (recent.has(key)) return false;
    recent.set(key, now());
    return true;
  }

  /** O cartão (chaves) de cada um fica à vista sob o código dele: só com o código já dá para chamar. */
  let lookingFor = null;
  function found(code, read) {
    if (!read || read.from.code !== code || lookingFor !== code || isImpostor(read.from)) return;
    lookingFor = null;
    link?.unsubscribe(topic('k', code));
    call({ code, s: read.from.s, b: read.from.b });
    changed();
  }
  function call(peer) {
    calling = { id: newId(), code: peer.code, peer, at: now() };
    whisper(peer, { kind: 'invite', room: calling.id, name: state.name });
  }

  let beating = null;
  function connected() {
    void alone(async () => {
      link.publish(topic('k', me), identity.sign(state.keys, { at: now() }), true);
      state.owed = state.owed.filter(entry => now() - entry.at < 60 * DAY);
      for (const { peer, id, data, context } of state.owed) letter(peer, { kind: 'accept', id, data, context });
      for (const id of state.gone ?? []) clear('g', id);
      for (const trade of state.trades) {
        if (trade.state === 'sent') { if (trade.cancelling) clear('c', trade.peer.code, trade.id); else resend(trade); }
        if (trade.state === 'listed') link.publish(topic('g', trade.id), poster(trade), true);
      }
      if (calling) whisper(calling.peer, { kind: 'invite', room: calling.id, name: state.name });
      beacon();
      changed();
    });
  }

  const actions = {
    look: () => {},
    name: ({ name }) => { state.name = cleanName(name); save(); },
    online: ({ on }) => { state.online = on === true; save(); if (!state.online) { leave(); wonder = null; calling = null; } },
    async call({ code }) {
      const wanted = String(code ?? '').replace(/\D/g, '');
      if (!identity.CODE.test(wanted)) return 'BAD_CODE';
      if (wanted === me) return 'OWN_CODE';
      if (!link?.ready) return 'OFFLINE';
      leave();
      const invite = invites.find(entry => entry.peer.code === wanted);
      if (invite) return answer(invite.id, true);
      const known = knows(wanted);
      if (known?.s) { call({ code: known.code, s: known.s, b: known.b }); return null; }
      lookingFor = wanted;
      calling = null;
      link.subscribe(topic('k', wanted));
      later(wait.pair, () => { if (lookingFor !== wanted) return; lookingFor = null; link?.unsubscribe(topic('k', wanted)); tell('tradeNoCode'); changed(); });
      return null;
    },
    hangUp: () => { if (lookingFor) link?.unsubscribe(topic('k', lookingFor)); lookingFor = null; calling = null; },
    answer: ({ id, yes }) => answer(id, yes === true),
    leave: () => leave(),
    forget: ({ code }) => { state.friends = state.friends.filter(friend => friend.code !== code); save(); },
    async offer({ slot }) {
      if (!room?.open) return 'GONE';
      const chosen = slot ? await vault.peek(slot) : null;
      if (slot && !chosen?.ok) return 'CHANGED';
      room = { ...room, mine: chosen && { data: chosen.data, context: chosen.context, mon: chosen.mon, slot }, ready: false, theirsReady: null };
      whisper(room.peer, { kind: 'offer', room: room.id, ...(chosen ? { data: chosen.data, context: chosen.context } : {}) });
      return null;
    },
    async ready({ on }) {
      if (!room?.mine || !room.theirs) return 'GONE';
      room.ready = on === true;
      room.turn = newId();
      whisper(room.peer, { kind: 'ready', room: room.id, on: room.ready, turn: room.turn, mine: print(room.mine), theirs: print(room.theirs) });
      await maybeSwap();
      return null;
    },
    wonder: ({ slot }) => (link?.ready ? startWonder(slot) : 'OFFLINE'),
    async wonderStop() {
      wonder = null;
      link?.unsubscribe(topic('w'));
      for (const trade of state.trades) if (trade.kind === 'wonder' && trade.state === 'sent') { trade.stopped = true; trade.again = false; cancel(trade); }
    },
    browse: ({ on }) => { browsing = on === true; if (browsing) link?.subscribe(topic('g', '+')); },
    async deposit({ slot, want }) {
      const wanted = cleanWant(want);
      if (!wanted) return 'BAD_REQUEST';
      if (!link?.ready) return 'OFFLINE';
      if (state.trades.filter(trade => trade.kind === 'gts').length >= MOST_OFFERS) return 'TOO_MANY';
      const found = await vault.peek(slot);
      if (found?.mon?.egg) return 'EGG';
      const trade = { id: newId(), kind: 'gts', role: 'A', want: wanted };
      const error = await hold(trade, slot);
      if (error) return error;
      trade.state = 'listed';
      save();
      link.publish(topic('g', trade.id), poster(trade), true);
      return null;
    },
    /** Tira do GTS o que é nosso, ou desiste de uma proposta que ninguém respondeu. */
    async withdraw({ id }) {
      const trade = find(id);
      if (trade?.state === 'listed') { unlist(id); await giveBack(trade, 'gtsBack'); return null; }
      if (trade?.state === 'sent') { cancel(trade); return null; }
      return 'GONE';
    },
    async propose({ id, slot }) {
      const offer = offers.get(id);
      if (!offer) return 'gtsGone';
      if (!link?.ready) return 'OFFLINE';
      if (offer.peer.code === me) return 'BAD_REQUEST';
      const found = await vault.peek(slot);
      if (!found?.ok) return 'CHANGED';
      if (!fits(found.mon, offer.want)) return 'NOT_WANTED';
      return commit({ id: newId(), kind: 'gts', role: 'B', peer: offer.peer, wanted: offer.mon }, slot, print(found), { offer: id });
    },
  };
  /** Avisa que desistiu e dá um tempo para uma decisão que já estivesse a caminho. */
  function cancel(trade, patience = wait.cancel) {
    if (trade.cancelling) return;
    trade.cancelling = true;
    save();
    clear('c', trade.peer.code, trade.id);
    later(patience, async () => {
      if (find(trade.id)?.state !== 'sent') return;
      undo(trade);
      await giveBack(trade, trade.again ? null : 'gtsBack');
      if (trade.again && !trade.stopped) await startWonder(trade.mine.slot, print(trade.mine));
    });
  }

  function view() {
    const shown = trade => ({ id: trade.id, kind: trade.kind, state: trade.cancelling ? 'cancelling' : trade.state, mon: trade.mine.mon, want: trade.want ?? null, wanted: trade.wanted ?? null, at: trade.at });
    return {
      code: me, name: state.name, online: state.online, connected: Boolean(link?.ready),
      friends: state.friends.map(({ code, name }) => ({ code, name })),
      invites: invites.filter(entry => now() - entry.at < 5 * 60_000).map(({ id, name, peer }) => ({ id, name, code: peer.code })),
      calling: calling?.code ?? lookingFor,
      room: room && { name: room.name, code: room.peer.code, mine: room.mine && { ...room.mine.mon, slot: room.mine.slot }, theirs: room.theirs?.mon ?? null, ready: room.ready, theirsReady: Boolean(room.theirsReady), trading: state.trades.some(trade => trade.kind === 'friend') },
      wonder: wonder ? { mon: wonder.mon, since: wonder.since } : null,
      pending: state.trades.map(shown),
      offers: [...offers.values()].filter(offer => offer.peer.code !== me).sort((a, b) => b.at - a.at).slice(0, 300).map(({ id, mon, want, at }) => ({ id, mon, want, at })),
      history: state.history, notice,
    };
  }

  return {
    get online() { return state.online; }, view, recover: () => alone(recover), received,
    attach(next) {
      link = next;
      link.subscribe(topic('in', me));
      link.subscribe(topic('c', me, '+'));
      if (browsing) link.subscribe(topic('g', '+'));
      if (wonder) link.subscribe(topic('w'));
      clearInterval(beating);
      beating = setInterval(beacon, wait.beacon);
      beating.unref?.();
    },
    detach() { clearInterval(beating); link = null; offers.clear(); changed(); },
    connected, changed,
    /** Um pedido da tela. Devolve { ok, error, view }. */
    ask(action, request = {}) {
      if (!Object.hasOwn(actions, action)) return Promise.resolve({ ok: false, error: 'BAD_REQUEST', view: view() });
      return alone(async () => {
        notice = null;
        const error = await actions[action](request) ?? null;
        changed();
        return { ok: !error, error, view: view() };
      });
    },
    stop() { clearInterval(beating); for (const timer of timers) clearTimeout(timer); },
  };
}

module.exports = { createTrades, cleanWant, fits };
