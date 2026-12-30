// Liga as trocas ao launcher: onde fica o diário, quem mexe nas caixas e a conexão, que só existe se a pessoa a ligou.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createTrades } = require('./trades.cjs');
const { BROKERS, createLink } = require('./link.cjs');

const SPACE = createHash('sha256').update('pcl trocas 1').digest('hex').slice(0, 20);

/** Junto das caixas do launcher: as duas coisas precisam andar juntas. */
function journal(file) {
  return {
    load() { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } },
    save(state) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(state));
      fs.renameSync(`${file}.tmp`, file);
    },
  };
}

function createService({ file, vault, onChange, onBoxes, onNotice, brokers = BROKERS, space = SPACE, times }) {
  let link = null;
  const store = journal(file);
  // Um diário que existe mas não se lê guarda Pokémon: melhor parar do que começar outro por cima.
  if (fs.existsSync(file) && !store.load()) throw new Error('diário de trocas ilegível');
  const trades = createTrades({ vault, store, space, onChange, onBoxes, onNotice, times });
  const follow = () => {
    if (trades.online && !link) {
      link = createLink(brokers, { onMessage: trades.received, onReady: trades.connected, onChange: () => { if (link) trades.changed(); } });
      trades.attach(link);
    } else if (!trades.online && link) { link.close(); link = null; trades.detach(); }
  };
  const ready = trades.recover().then(follow);
  return {
    view: () => trades.view(),
    async ask(action, request) { await ready; const result = await trades.ask(action, request); follow(); return { ...result, view: trades.view() }; },
    stop() { trades.stop(); link?.close(); link = null; },
  };
}

module.exports = { createService };
