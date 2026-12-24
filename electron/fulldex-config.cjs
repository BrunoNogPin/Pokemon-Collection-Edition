// "Plug and play": desliga os extras do FullDex antes de abrir o jogo.
// O FullDex guarda as opções em ssrecomp.cfg, na pasta do save.
const path = require('node:path');
const fs = require('node:fs');

const PLUG_AND_PLAY = {
  layout_chosen: '1', // não perguntar o layout na primeira vez
  start_button: 'menu', // Start do controle abre o menu do FullDex
  pad_touch: '1', // analógico direito move o cursor da tela de toque; gatilho esquerdo toca
  party_hud: '0', // em widescreen, equipe e mapa cobrem os nomes na batalha
  map_hud: '0',
  status_bar: '0',
  show_fps: '0',
  companion_overlay: '0',
  web_companion: '0',
  repel_prompt: '0',
  level_cap_warn: '0',
};

/** Menus do FullDex (DS) no idioma do launcher. O texto do jogo vem da ROM; o menu dos jogos de GBA só existe em inglês. */
const LANGUAGES = { 'pt-BR': 'pt', en: 'en', es: 'es', ja: 'ja' };
const menuLanguage = language => (LANGUAGES[language] ? { list_lang: LANGUAGES[language] } : {});

/** Quick Resume com o estado automático do próprio FullDex. Sem "keep", não mexe em auto_state. */
const resumeOptions = ({ keep = false, resume = false } = {}) => ({ auto_resume: resume ? '1' : '0', ...(keep ? { auto_state: '1' } : {}) });

/** Mantém as demais opções do usuário e uma linha por chave. */
function mergeConfig(current, overrides = PLUG_AND_PLAY) {
  const entries = new Map();
  for (const line of current.split(/\r?\n/)) {
    const separator = line.indexOf('=');
    if (separator > 0) entries.set(line.slice(0, separator), line.slice(separator + 1));
  }
  for (const [key, value] of Object.entries(overrides)) entries.set(key, value);
  return `${[...entries].map(([key, value]) => `${key}=${value}`).join('\n')}\n`;
}

function applyPlugAndPlay(saves, language, quick) {
  const file = path.join(saves, 'ssrecomp.cfg');
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  fs.writeFileSync(file, mergeConfig(current, { ...PLUG_AND_PLAY, ...menuLanguage(language), ...resumeOptions(quick) }));
}

/** Jogos de GBA ignoram --save e --fullscreen: isso vai no settings.cfg ao lado do programa. */
function applyGbaSettings(engineDirectory, saves, fullscreen, quick) {
  const file = path.join(engineDirectory, 'settings.cfg');
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  fs.writeFileSync(file, mergeConfig(current, { saves_folder: saves, fullscreen: fullscreen ? '1' : '0', ...resumeOptions(quick) }));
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

module.exports = { adoptDsSave, mergeConfig, applyPlugAndPlay, applyGbaSettings, adoptGbaSave };
