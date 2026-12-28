// Os jogos de Switch leem milhares de arquivos pequenos (os shaders já traduzidos) a cada abertura. Num HD isso leva minutos.
// Com o launcher num HD e o Windows num SSD, essa pasta passa para o SSD e um atalho fica no lugar: o programa não percebe.
// Só o cache sai do lugar. Ele é refeito pelo jogo se sumir; o save e o jogo montado ficam onde estavam.
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');

const SPARE_BYTES = 10 * 1024 ** 3; // o que precisa sobrar no SSD depois da mudança

const driveOf = folder => path.parse(path.resolve(folder)).root.toUpperCase();
const isLink = folder => { try { return fs.lstatSync(folder).isSymbolicLink(); } catch { return false; } };

const mediaOf = drive => new Promise(resolve => execFile('powershell.exe',
  ['-NoProfile', '-Command', `(Get-Partition -DriveLetter ${drive[0]} | Get-Disk | Get-PhysicalDisk).MediaType`],
  { windowsHide: true, timeout: 20_000 }, (error, output) => resolve(error ? '' : output.trim())));

/** Vale a pena só de um HD para um SSD. */
async function isFaster(from, to) {
  if (process.platform !== 'win32' || !/^[A-Z]:/.test(driveOf(from)) || !/^[A-Z]:/.test(driveOf(to)) || driveOf(from) === driveOf(to)) return false;
  const [slow, fast] = await Promise.all([mediaOf(driveOf(from)), mediaOf(driveOf(to))]);
  return slow === 'HDD' && fast === 'SSD';
}

async function sizeOf(folder) {
  let total = 0;
  for (const entry of await fs.promises.readdir(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) total += (await fs.promises.stat(path.join(entry.parentPath, entry.name))).size;
  }
  return total;
}

/** O disco do atalho foi trocado ou limpo: sem a pasta de destino o jogo não gravaria nada. */
function repairCache(cache) {
  if (isLink(cache) && !fs.existsSync(cache)) {
    try { fs.mkdirSync(fs.readlinkSync(cache), { recursive: true }); }
    catch { fs.unlinkSync(cache); }
  }
}

/** Muda a pasta para o disco rápido. canSwap: falso se um jogo abriu no meio da cópia (a mudança fica para a próxima vez). */
async function moveCache(cache, target, canSwap = () => true, faster = isFaster, spare = SPARE_BYTES) {
  const copy = `${target}.novo`;
  const old = `${cache}.antigo`;
  // O launcher pode ter fechado enquanto apagava a cópia velha.
  if (isLink(cache)) { await fs.promises.rm(old, { recursive: true, force: true }); return false; }
  if (!fs.existsSync(cache) || !await faster(cache, target)) return false;
  await fs.promises.rm(copy, { recursive: true, force: true });
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const size = await sizeOf(cache);
  const disk = await fs.promises.statfs(path.dirname(target));
  if (disk.bavail * disk.bsize < size + spare) return false;
  await fs.promises.cp(cache, copy, { recursive: true });
  if (!canSwap() || await sizeOf(copy) !== size) { await fs.promises.rm(copy, { recursive: true, force: true }); return false; }
  await fs.promises.rm(target, { recursive: true, force: true });
  await fs.promises.rm(old, { recursive: true, force: true });
  if (!canSwap()) return false;
  // Sem espera entre as três trocas: nenhum jogo abre no meio.
  fs.renameSync(copy, target);
  fs.renameSync(cache, old);
  try { fs.symlinkSync(target, cache, 'junction'); }
  catch (error) { fs.renameSync(old, cache); throw error; }
  await fs.promises.rm(old, { recursive: true, force: true });
  return true;
}

module.exports = { moveCache, repairCache };
