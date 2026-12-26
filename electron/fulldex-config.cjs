// "Plug and play": desliga os extras do FullDex antes de abrir o jogo.
// O FullDex guarda as opções em ssrecomp.cfg, na pasta do save.
const path = require('node:path');
const fs = require('node:fs');

const PLUG_AND_PLAY = {
  layout_chosen: '1', // não perguntar o layout na primeira vez
  start_button: 'menu', // Start do controle abre o menu do FullDex
  pad_touch: '1', // analógico direito move o cursor da tela de toque; gatilho esquerdo toca
  companion_overlay: '0',
  web_companion: '0',
  repel_prompt: '0',
  nav_style: 'off', // o relógio de aplicativos do FullDex
};
/** Extras que começam desligados, até a pessoa ligar no menu de pausa. Em widescreen, equipe e mapa cobrem os nomes na batalha. */
const STARTS_OFF = { party_hud: '0', map_hud: '0', status_bar: '0', show_fps: '0', level_cap_warn: '0' };
/** Tela cheia e estilo do controle, que são os do launcher. Por posição, o botão da direita é o A. */
const chosen = ({ fullscreen = false, padLayout = 'standard' } = {}) => ({ fullscreen: fullscreen ? '1' : '0', buttons: padLayout === 'nintendo' ? 'positions' : 'labels' });

/** Menus do FullDex (DS) no idioma do launcher. O texto do jogo vem da ROM; o menu dos jogos de GBA só existe em inglês. */
const LANGUAGES = { 'pt-BR': 'pt', en: 'en', es: 'es', ja: 'ja' };
const menuLanguage = language => (LANGUAGES[language] ? { list_lang: LANGUAGES[language] } : {});

/** Quick Resume com o estado automático do próprio FullDex. Sem "keep", não mexe em auto_state. */
const resumeOptions = ({ keep = false, resume = false } = {}) => ({ auto_resume: resume ? '1' : '0', ...(keep ? { auto_state: '1' } : {}) });

/** Mantém as demais opções do usuário e uma linha por chave. Um valor undefined tira a linha. */
function mergeConfig(current, overrides = PLUG_AND_PLAY) {
  const entries = new Map();
  for (const line of current.split(/\r?\n/)) {
    const separator = line.indexOf('=');
    if (separator > 0) entries.set(line.slice(0, separator), line.slice(separator + 1));
  }
  for (const [key, value] of Object.entries(overrides)) if (value === undefined) entries.delete(key); else entries.set(key, value);
  return `${[...entries].map(([key, value]) => `${key}=${value}`).join('\n')}\n`;
}

const update = (file, overrides) => fs.writeFileSync(file, mergeConfig(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', overrides));

/** choices: { fullscreen, padLayout }. */
function applyPlugAndPlay(saves, language, choices, quick) {
  const file = path.join(saves, 'ssrecomp.cfg');
  const first = !fs.existsSync(file) || !/^party_hud=/m.test(fs.readFileSync(file, 'utf8'));
  update(file, { ...(first ? STARTS_OFF : {}), ...PLUG_AND_PLAY, ...menuLanguage(language), ...chosen(choices), ...resumeOptions(quick) });
}

/** Jogos de GBA ignoram --save e --fullscreen: isso vai no settings.cfg ao lado do programa e nas opções dos jogos. */
function applyGbaSettings(engineDirectory, saves, choices, quick) {
  update(path.join(engineDirectory, 'settings.cfg'), { saves_folder: saves, ...chosen(choices), ...resumeOptions(quick) });
  update(path.join(engineDirectory, 'gba-settings.ini'), { nav_style: 'off', gba_start: 'start', ...chosen(choices) });
}

/** Traz o save feito no mGBA (nome da ROM) para o nome que o FullDex usa (id do jogo). */
function adoptGbaSave(saves, rom, gameId) {
  const previous = path.join(saves, `${path.parse(rom).name}.sav`);
  const next = path.join(saves, `${gameId}.sav`);
  if (fs.existsSync(previous) && !fs.existsSync(next)) fs.copyFileSync(previous, next);
}

/** Diamond e Pearl já rodaram no melonDS, que grava ao lado da ROM: traz esse save na primeira vez. */
function adoptDsSave(save, rom) {
  const previous = path.join(path.dirname(rom), `${path.parse(rom).name}.sav`);
  if (fs.existsSync(previous) && !fs.existsSync(save)) fs.copyFileSync(previous, save);
}

const FOLLOWERS = 'seguidores.nds';
/**
 * O Pokémon que segue o jogador nos jogos de GBA usa as figuras da ROM de HeartGold ou SoulSilver da pessoa, e o FullDex só a
 * procura na pasta dele. Um atalho (sem gastar espaço) a deixa lá, com nome sem acento; entre discos diferentes, uma cópia.
 */
function lendFollowers(engineDirectory, roms) {
  const source = roms.heartgold ?? roms.soulsilver;
  if (!source) return;
  const folder = path.join(engineDirectory, 'roms');
  const target = path.join(folder, FOLLOWERS);
  try {
    const { size, mtimeMs } = fs.statSync(source);
    const now = fs.existsSync(target) ? fs.statSync(target) : null;
    if (now && now.size === size && Math.abs(now.mtimeMs - mtimeMs) < 2000) return;
    fs.mkdirSync(folder, { recursive: true });
    fs.rmSync(target, { force: true });
    try { fs.linkSync(source, target); } catch { fs.cpSync(source, target, { preserveTimestamps: true }); }
  } catch (error) { console.error('[launch]', error.message); } // sem elas, o jogo abre sem o seguidor
}

module.exports = { lendFollowers, adoptDsSave, mergeConfig, applyPlugAndPlay, applyGbaSettings, adoptGbaSave };
