// Fichas da Pokédex (atributos, evoluções, lugares e golpes) de cada jogo. Tirá-las do leitor de saves leva cerca de um
// segundo, então ficam guardadas: o arquivo de cada jogo é feito uma vez e refeito só quando o leitor muda.
const path = require('node:path');
const fs = require('node:fs');
const { programFolder } = require('./folders.cjs');

const READER = path.join(programFolder, 'tools', 'savetool', 'savetool.exe');
const AT_ONCE = 6; // jogos por pedido: o de um só já custa quase meio segundo para abrir o leitor

/** folder: onde guardar (null: só na memória). run: faz um pedido ao leitor de saves. */
function createGuide(folder, run) {
  /** "idioma versão" -> Map de espécie para ficha, sem os golpes, que só a Pokédex de dentro do jogo mostra. */
  const books = new Map();
  let warming = Promise.resolve();
  const wanted = new Set();

  const reader = () => { try { const { size, mtimeMs } = fs.statSync(READER); return `${size}-${Math.round(mtimeMs)}`; } catch { return null; } };
  const fileOf = (language, version) => folder && path.join(folder, `${language}-${version}.json`);
  const keep = (language, version, entries) => books.set(`${language} ${version}`, new Map(entries.map(({ moves: _, ...entry }) => [entry.species, entry])));

  /** Todas as fichas guardadas de um jogo, ou null se faltam ou são de outro leitor. */
  function load(language, version) {
    const file = fileOf(language, version);
    if (!file) return null;
    try {
      const { by, entries } = JSON.parse(fs.readFileSync(file, 'utf8'));
      return by === reader() && Array.isArray(entries) ? entries : null;
    } catch { return null; }
  }
  function store(language, version, entries) {
    const file = fileOf(language, version);
    if (!file) return;
    try {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify({ by: reader(), entries }));
      fs.renameSync(`${file}.tmp`, file);
    } catch (error) { console.error('[guide]', error.message); } // sem o arquivo, ela é refeita na próxima vez
  }

  function has(language, version) {
    if (books.has(`${language} ${version}`)) return true;
    const entries = load(language, version);
    if (entries) keep(language, version, entries);
    return entries !== null;
  }

  /** Prepara os jogos que faltam, um grupo de cada vez, sem segurar quem pediu. */
  function warm(language, versions) {
    const missing = versions.filter(version => !wanted.has(`${language} ${version}`) && !has(language, version));
    for (const version of missing) wanted.add(`${language} ${version}`);
    for (let at = 0; at < missing.length; at += AT_ONCE) {
      const group = missing.slice(at, at + AT_ONCE);
      warming = warming.then(async () => {
        const entries = await run({ command: 'guide', language, versions: group, species: 0 });
        for (const version of group) {
          wanted.delete(`${language} ${version}`);
          const own = Array.isArray(entries) ? entries.filter(entry => entry.version === version) : [];
          if (own.length === 0) continue;
          keep(language, version, own);
          store(language, version, own);
        }
      });
    }
    return warming;
  }

  /** Ficha de um Pokémon em cada jogo pedido. Se alguma falta, responde só por ele e prepara o resto para as próximas. */
  async function find(language, versions, species) {
    if (versions.every(version => has(language, version))) return versions.flatMap(version => books.get(`${language} ${version}`).get(species) ?? []);
    const entries = await run({ command: 'guide', language, versions, species });
    void warm(language, versions);
    return entries;
  }

  /** Todas as fichas de um jogo, com os golpes. */
  async function all(language, version) {
    const ready = load(language, version);
    if (ready) return ready;
    const entries = await run({ command: 'guide', language, versions: [version], species: 0 });
    if (Array.isArray(entries) && entries.length > 0) { keep(language, version, entries); store(language, version, entries); }
    return entries;
  }

  return { warm, find, all };
}

module.exports = { createGuide };
