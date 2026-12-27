// Brilliant Diamond (e Shining Pearl, quando o programa o aceitar): o uDPRE converte os arquivos da cópia da pessoa para um programa de PC feito em Unity. Nada é compilado, e o jogo
// convertido fica na própria pasta do motor. O save dele fica no perfil do Windows, num lugar fixo; o launcher o troca com saves/.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { syncSave, archiveSave } = require('./saves.cjs');
const { setOptions } = require('./recomp-options.cjs');
const { titleOf } = require('./roms.cjs');

const USER = '00000000000000010000000000000000'; // o programa usa sempre este
const MIN_SAVE_BYTES = 0xe9828; // o menor save de verdade, o da versão 1.0
const gameProgram = executable => path.join(path.dirname(executable), 'Dpr.exe');
/** O jogo guarda tudo aqui, seja qual for a pasta em que está instalado. */
const profileFolder = (home = os.homedir()) => path.join(home, 'AppData', 'LocalLow', 'DefaultCompany', 'Dpr');

/** Andamento da conversão, de 0 a 100. As linhas seguem a ordem do programa: pacotes, arquivos do jogo, som e filmes. */
function convertPercent(line) {
  const progress = /^(bundles|player files|audio and movies): (\d+)\/(\d+)/.exec(line);
  if (!progress || Number(progress[3]) === 0) return null;
  const [from, size] = { bundles: [0, 88], 'player files': [88, 4], 'audio and movies': [92, 8] }[progress[1]];
  return from + size * Number(progress[2]) / Number(progress[3]);
}

/** Etapa do preparo que converte a cópia já aberta (a pasta com romfs). Interrompida, continua de onde parou. */
const convertStep = (executable, input, overall) => ({
  program: executable, args: ['convert', input, '--mods', 'none'], cwd: path.dirname(executable),
  percent: line => { const value = convertPercent(line); return value === null ? null : overall(value); },
  ready: () => fs.existsSync(gameProgram(executable)),
});

const innerSave = (gameId, profile = profileFolder()) => path.join(profile, 'nn', 'save', titleOf(gameId).toUpperCase(), USER, 'SaveData.bin');

/**
 * Deixa o mesmo save nos dois lados: vale o gravado por último. O que o jogo tinha é guardado em saves/backups/launcher antes de ser
 * trocado: a pasta dele é a mesma de qualquer outra instalação do programa, e pode haver ali um save que não passou pelo launcher.
 */
function exchange(gameId, save, profile = profileFolder()) {
  const inner = innerSave(gameId, profile);
  const keepInner = () => {
    if (!fs.existsSync(inner)) return;
    const kept = path.join(path.dirname(save), `${path.parse(save).name}.do-jogo.sav`);
    fs.copyFileSync(inner, kept);
    archiveSave(kept, true);
  };
  syncSave(save, inner, content => content.length >= MIN_SAVE_BYTES, keepInner);
}

/** Botões da frente do controle em cada estilo: a ação do jogo e o botão, pelos nomes de um controle de Xbox. */
const FACES = { standard: { A: 'A', B: 'B', X: 'X', Y: 'Y' }, nintendo: { A: 'B', B: 'A', X: 'Y', Y: 'X' } };

/**
 * Passa os botões para o estilo escolhido nas Configurações, se a pessoa não os trocou um a um nas opções do jogo.
 * Sem essas linhas o programa usa a posição dos botões de um controle de Switch.
 */
function applyPadLayout(text, padLayout) {
  const value = action => new RegExp(`^pad\\.${action}=(\\S+)`, 'm').exec(text)?.[1] ?? FACES.nintendo[action];
  const untouched = Object.values(FACES).some(faces => Object.keys(faces).every(action => value(action) === faces[action]));
  const faces = FACES[padLayout] ?? FACES.standard;
  return untouched ? setOptions(text, Object.fromEntries(Object.entries(faces).map(([action, button]) => [`pad.${action}`, button])), '=') : text;
}

/**
 * O programa abre a partida para a rede da casa e põe um chat na tela, que o Enter ativa. Aqui ele começa desligado;
 * quem o ligar na janela LAN do uDPRE (que escreve estas linhas) fica com a própria escolha.
 */
function withoutNetwork(text) {
  const missing = ['lan', 'world'].filter(name => !new RegExp(`^${name}=`, 'm').test(text));
  return setOptions(text, Object.fromEntries(missing.map(name => [name, 0])), '=');
}

/** Abre o jogo convertido. onStart recebe o programa; onExit, o código de saída, com o save já de volta em saves/. */
async function play(executable, { gameId, save, fullscreen, padLayout, settings, env }, onStart, onExit) {
  exchange(gameId, save);
  const text = fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : '';
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, withoutNetwork(applyPadLayout(text, padLayout)));
  const program = gameProgram(executable);
  const child = spawn(program, ['-screen-fullscreen', fullscreen ? '1' : '0'], { cwd: path.dirname(program), stdio: 'ignore', env: { ...process.env, ...env } });
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  onStart(child);
  child.once('exit', code => {
    try { exchange(gameId, save); } catch (error) { console.error('[convertido]', error); }
    onExit(code);
  });
}

module.exports = { convertPercent, convertStep, innerSave, exchange, profileFolder, gameProgram, applyPadLayout, withoutNetwork, play };
