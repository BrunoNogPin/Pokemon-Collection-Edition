// Versões do launcher no GitHub (usado pelo agente Bill):
//   node scripts/publica-versao.mjs confere                      só olha: o que subiria e se pode subir
//   node scripts/publica-versao.mjs prepara <correcao|novidade|marco>   número novo, commit e etiqueta, só neste PC; as notas são o "Em andamento" do CHANGELOG.md
//   node scripts/publica-versao.mjs envia                        manda o ramo atual e a etiqueta para o GitHub e põe o .zip do programa em Releases
// Entre "prepara" e "envia", monte o .zip da versão: npm run package. O .zip sobe pelo programa oficial do GitHub (gh), com o login da pessoa.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }).trim();
const tryGit = (...args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trim(); } catch { return ''; } };
const version = () => JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;

// O que nunca sobe: jogos, saves, estados, músicas, motores e senhas. Vale para tudo que os commits novos tocam, até o que já foi apagado.
const FORBIDDEN = [
  /^(Roms|saves|saves-exemplos|music|engines|Ideias de Menus)\//i,
  /\.(gb|gbc|gba|nds|3ds|cci|cxi|cia|xci|xcz|nsp|nsz|nup|nca|sav|dsv|srm|state|mp3|ogg|flac|wav|m4a|exe|dll|pem|pfx)$/i,
  /(^|\/)(\.env[^/]*|[^/]*\.keys)$/i,
];
// Exceção autorizada pelo autor em 25/12/2026: as pontes do menu de pausa, geradas do código do projeto (scripts/build-shim.mjs).
const ALLOWED = new Set(['electron/shim/SDL2.dll', 'electron/shim/SDL3.dll', 'electron/shim/version.dll', 'electron/gerador/gerador.exe']);
// As músicas do launcher, compostas por scripts/compose-music.py, também são do projeto.
for (const id of ['abertura', 'start', 'jogos', 'bank', 'pokedex']) { ALLOWED.add(`Assets/_standard/musicas/${id}.ogg`); ALLOWED.add(`public/assets/musica-${id}.ogg`); }
const MAX_MB = 50; // o GitHub avisa a partir daí e recusa acima de 100

const GH = ['C:/Program Files/GitHub CLI/gh.exe'].find(existsSync) ?? 'gh';
const gh = (...args) => execFileSync(GH, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }).trim();
const tryGh = (...args) => { try { return gh(...args); } catch { return null; } };

/** O programa montado por npm run package, e o que impede de enviá-lo. */
function zipFile() {
  const file = path.join(root, 'release', `Pokemon-Collection-Launcher-${version()}.zip`);
  const problems = [];
  if (!existsSync(file)) problems.push(`Falta o .zip da versão ${version()}: rode "npm run package".`);
  else if (statSync(file).mtimeMs < Number(git('log', '-1', '--format=%ct')) * 1000) problems.push('O .zip é mais velho que o último commit: rode "npm run package".');
  if (tryGh('auth', 'status', '--hostname', 'github.com') === null) problems.push('O gh está sem login: a pessoa precisa rodar "gh auth login" no terminal dela.');
  return { file, problems };
}

/** Cria o release da etiqueta, ou completa o que ficou pela metade, e confere se o .zip chegou inteiro. */
function release(name, tag, file) {
  const asset = path.basename(file);
  if (tryGh('release', 'view', tag, '--repo', name) === null) {
    gh('release', 'create', tag, file, '--repo', name, '--verify-tag', '--latest', '--title', `Versão ${version()}`, '--notes', git('tag', '--list', '--format=%(contents:body)', tag));
  } else gh('release', 'upload', tag, file, '--repo', name, '--clobber');
  const sent = JSON.parse(gh('release', 'view', tag, '--repo', name, '--json', 'assets')).assets.find(entry => entry.name === asset);
  if (sent?.size !== statSync(file).size) throw new Error('o .zip não chegou inteiro ao GitHub: rode "envia" de novo');
}

/** Endereço do repositório no GitHub ("dono/nome"), pelo remoto origin. */
const repository = () => /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(tryGit('config', '--get', 'remote.origin.url'))?.[1] ?? null;

/** Sem se identificar, um repositório privado não existe para o GitHub (404). */
async function isPrivate(name) {
  const response = await fetch(`https://api.github.com/repos/${name}`, { headers: { 'User-Agent': 'publica-versao' } });
  if (response.status === 404) return true;
  if (response.ok) return false;
  throw new Error(`o GitHub respondeu ${response.status}`);
}

/** Motivos para não enviar, e o resumo do que iria. */
async function check() {
  const problems = [];
  const branch = tryGit('symbolic-ref', '--short', 'HEAD');
  if (!branch) problems.push('Não há um ramo aberto (HEAD solto).');
  if (git('status', '--porcelain')) problems.push('Há alterações sem commit.');
  const name = repository();
  if (!name) problems.push('O remoto origin não é do GitHub.');
  else {
    try { if (!await isPrivate(name)) problems.push('O repositório está PÚBLICO: as artes não podem subir assim.'); }
    catch (error) { problems.push(`Não deu para confirmar que o repositório é privado (${error.message}).`); }
    try { git('fetch', '--quiet', '--tags', 'origin'); } catch { problems.push('Não consegui falar com o GitHub.'); }
  }
  const remote = `origin/${branch}`;
  if (tryGit('rev-parse', '--verify', '--quiet', remote) && tryGit('rev-list', '--count', `HEAD..${remote}`) !== '0') {
    problems.push(`O GitHub tem commits em ${branch} que não estão aqui.`);
  }
  // Só o que o GitHub ainda não tem.
  const commits = git('log', '--format=%h %s', 'HEAD', '--not', '--remotes=origin').split('\n').filter(Boolean);
  const objects = git('rev-list', '--objects', 'HEAD', '--not', '--remotes=origin').split('\n').filter(line => line.includes(' '));
  for (const file of new Set(objects.map(line => line.slice(line.indexOf(' ') + 1)))) {
    if (!ALLOWED.has(file) && FORBIDDEN.some(rule => rule.test(file))) problems.push(`Não pode subir: ${file}`);
  }
  if (objects.length) {
    const sizes = execFileSync('git', ['cat-file', '--batch-check=%(objecttype) %(objectsize) %(rest)'], { cwd: root, encoding: 'utf8', input: objects.join('\n'), maxBuffer: 64 << 20 });
    for (const [, size, file] of sizes.matchAll(/^blob (\d+) (.*)$/gm)) {
      if (Number(size) > MAX_MB << 20) problems.push(`Arquivo grande demais (${Math.round(size / 2 ** 20)} MB): ${file}`);
    }
  }
  return { branch, name, commits, problems };
}

function report({ branch, name, commits, problems }) {
  console.log(`Versão atual: ${version()} · última etiqueta: ${tryGit('describe', '--tags', '--abbrev=0', '--match', 'v*') || 'nenhuma'}`);
  console.log(`Ramo: ${branch} -> ${name}`);
  console.log(`Commits que o GitHub ainda não tem: ${commits.length}\n${commits.map(line => `  ${line}`).join('\n')}`);
  console.log(problems.length ? `\nNÃO PODE SUBIR:\n${problems.map(line => `  - ${line}`).join('\n')}` : '\nPode subir.');
}

const PENDING = '## Em andamento\n';
/** O CHANGELOG.md com o "Em andamento" fechado na versão nova, e as notas dela. */
export function closePending(text, version, date) {
  const start = text.indexOf(PENDING);
  if (start < 0) throw new Error('o CHANGELOG.md não tem a parte "Em andamento"');
  const from = start + PENDING.length;
  const next = text.indexOf('\n## ', from);
  const notes = text.slice(from, next < 0 ? undefined : next).trim();
  if (!notes) throw new Error('o "Em andamento" do CHANGELOG.md está vazio');
  return { notes, text: `${text.slice(0, from)}\n## ${version} (${date})\n\n${notes}\n${next < 0 ? '' : text.slice(next)}` };
}

async function main([command, kind]) {
  if (command === 'confere') {
    const result = await check();
    report(result);
    return result.problems.length ? 1 : 0;
  }
  if (command === 'prepara') {
    const level = { correcao: 'patch', novidade: 'minor', marco: 'major' }[kind];
    if (!level) throw new Error('uso: prepara <correcao|novidade|marco>');
    if (git('status', '--porcelain')) throw new Error('há alterações sem commit');
    const parts = version().split('.').map(Number);
    const next = { patch: [parts[0], parts[1], parts[2] + 1], minor: [parts[0], parts[1] + 1, 0], major: [parts[0] + 1, 0, 0] }[level].join('.');
    if (tryGit('tag', '--list', `v${next}`)) throw new Error(`a etiqueta v${next} já existe`);
    const day = new Date();
    const date = [day.getDate(), day.getMonth() + 1].map(value => String(value).padStart(2, '0')).concat(day.getFullYear()).join('/');
    const log = path.join(root, 'CHANGELOG.md');
    const { notes, text: closed } = closePending(readFileSync(log, 'utf8').replaceAll('\r\n', '\n'), next, date);
    writeFileSync(log, closed);
    for (const file of ['package.json', 'package-lock.json']) {
      const target = path.join(root, file);
      const text = readFileSync(target, 'utf8');
      const data = JSON.parse(text);
      data.version = next;
      if (data.packages?.['']) data.packages[''].version = next;
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`.replaceAll('\n', eol));
    }
    git('add', 'package.json', 'package-lock.json', 'CHANGELOG.md');
    git('commit', '--quiet', '-m', `Versão ${next}`, '-m', notes);
    git('tag', '-a', '--cleanup=whitespace', `v${next}`, '-m', `Versão ${next}`, '-m', notes);
    console.log(`Versão ${next} pronta neste computador. Nada foi enviado.`);
    return 0;
  }
  if (command === 'envia') {
    const result = await check();
    const tag = `v${version()}`;
    if (tryGit('rev-parse', '--verify', '--quiet', `${tag}^{commit}`) !== git('rev-parse', 'HEAD')) result.problems.push(`A etiqueta ${tag} não está no último commit: rode "prepara" antes.`);
    const zip = zipFile();
    result.problems.push(...zip.problems);
    report(result);
    if (result.problems.length) return 1;
    // Ramo e etiqueta juntos: ou sobem os dois, ou nenhum. Nunca força.
    git('push', '--atomic', '--set-upstream', 'origin', result.branch, `refs/tags/${tag}`);
    const sent = git('ls-remote', 'origin', `refs/heads/${result.branch}`).split('\t')[0];
    if (sent !== git('rev-parse', 'HEAD')) throw new Error('o GitHub não ficou com o último commit');
    release(result.name, tag, zip.file);
    console.log(`Enviado, com o .zip: https://github.com/${result.name}/releases/tag/${tag}`);
    return 0;
  }
  throw new Error('uso: confere | prepara <correcao|novidade|marco> | envia');
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => { console.error(`Erro: ${error.message}`); process.exitCode = 1; });
