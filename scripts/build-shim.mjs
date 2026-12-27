// Compila as pontes entre o launcher e os jogos (electron/shim): SDL2.dll, para o FullDex, SDL3.dll, para os de Switch, e
// version.dll, para os convertidos em Unity.
// E o gerador.exe (electron/gerador), que divide o preparo dos jogos de Switch entre os núcleos.
//   node scripts/build-shim.mjs
// Só é preciso depois de mudar electron/shim/*.c, *.h ou gerador.c; os programas prontos vão para o repositório.
// Usa o gcc que vem nos jogos de 3DS já preparados pelo FullDex e duas peças oficiais do Khronos em tools/vulkan (fora do Git):
//   headers/  o pacote Vulkan-Headers 1.3.296 (github.com/KhronosGroup/Vulkan-Headers)
//   glslang/  o compilador de shaders (github.com/KhronosGroup/glslang/releases); sem ele, vale o framegen_spv.h já pronto
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { SHIMS, sourceHash } = createRequire(import.meta.url)('../electron/shim.cjs');
const folder = path.join(root, 'electron', 'shim');
const find = (directory, name) => fs.globSync(`**/${name}`, { cwd: path.join(root, 'engines', directory) }).map(file => path.join(root, 'engines', directory, file));

/** Nomes que uma DLL oferece, para a ponte repassar tudo o que ela não trata. */
function exportNames(dll) {
  const data = fs.readFileSync(dll);
  const pe = data.readUInt32LE(0x3c);
  const table = pe + 24 + data.readUInt16LE(pe + 20);
  const offset = address => {
    for (let index = 0; index < data.readUInt16LE(pe + 6); index += 1) {
      const section = table + index * 40;
      const start = data.readUInt32LE(section + 12);
      if (address >= start && address < start + data.readUInt32LE(section + 16)) return address - start + data.readUInt32LE(section + 20);
    }
    throw new Error('DLL inválida');
  };
  const directory = offset(data.readUInt32LE(pe + 24 + 112));
  const names = offset(data.readUInt32LE(directory + 32));
  return Array.from({ length: data.readUInt32LE(directory + 24) }, (_, index) => {
    const at = offset(data.readUInt32LE(names + index * 4));
    return data.toString('latin1', at, data.indexOf(0, at));
  });
}

const [gcc] = find('fulldex', 'w64devkit/bin/gcc.exe');
if (!gcc) { console.error('Nenhum jogo de 3DS preparado: falta o gcc que vem com eles.'); process.exit(1); }
const vulkan = path.join(root, 'tools', 'vulkan', 'headers', 'include');
if (!fs.existsSync(vulkan)) { console.error('Faltam os cabeçalhos do Vulkan em tools/vulkan/headers.'); process.exit(1); }
const glslang = path.join(root, 'tools', 'vulkan', 'glslang', 'bin', 'glslang.exe');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-shim-'));
try {
  if (fs.existsSync(glslang)) {
    const stages = ['luma', 'down', 'match', 'smooth', 'warp'].map(stage => {
      const output = path.join(temporary, `${stage}.h`);
      execFileSync(glslang, ['-V', `-D${stage.toUpperCase()}`, '-S', 'comp', '--vn', `spv_${stage}`, '-o', output, path.join(folder, 'framegen.comp')], { stdio: ['ignore', 'pipe', 'inherit'] });
      return fs.readFileSync(output, 'utf8').replace(/^\s*(\/\/|#pragma).*$/gm, '').trim();
    });
    fs.writeFileSync(path.join(folder, 'framegen_spv.h'), `// Gerado de framegen.comp por scripts/build-shim.mjs.\n${stages.join('\n')}\n`);
  }
  const compile = (dll, source, definitions) => execFileSync(gcc, ['-shared', '-O2', '-s', '-Wall', '-Wextra', '-Wno-cast-function-type', '-o', path.join(folder, dll), path.join(folder, source), definitions, '-I', vulkan, '-luser32', '-lgdi32'], {
    stdio: 'inherit', env: { ...process.env, PATH: `${path.dirname(gcc)};${process.env.PATH ?? ''}` },
  });
  for (const { dll, kept, source, engines } of Object.values(SHIMS)) {
    if (!kept) { compile(dll, source, path.join(folder, `${path.parse(source).name}.def`)); console.log(dll); continue; }
    const own = [...fs.readFileSync(path.join(folder, source), 'utf8').matchAll(/__declspec\(dllexport\)[^(]*?(\w+)\(/g)].map(match => match[1]);
    // Um motor com a ponte já instalada tem a original com o outro nome.
    const originals = engines.flatMap(engine => find(engine, kept).concat(find(engine, dll))).filter((file, _index, files) => path.basename(file) === kept || !files.includes(path.join(path.dirname(file), kept)));
    const names = [...new Set(originals.flatMap(exportNames))].sort();
    const missing = own.filter(name => !names.includes(name));
    if (missing.length > 0) throw new Error(`${dll}: ${missing.join(', ')} não existe na original`);
    const definitions = path.join(temporary, `${dll}.def`);
    fs.writeFileSync(definitions, ['EXPORTS', ...names.map(name => (own.includes(name) ? name : `${name} = ${path.parse(kept).name}.${name}`)), ''].join('\n'));
    compile(dll, source, definitions);
    console.log(`${dll}: ${names.length} funções, ${own.length} próprias, ${originals.length} originais conferidas`);
  }
  const generator = path.join(root, 'electron', 'gerador', 'gerador');
  execFileSync(gcc, ['-O2', '-s', '-Wall', '-Wextra', '-municode', '-o', `${generator}.exe`, `${generator}.c`], { stdio: 'inherit', env: { ...process.env, PATH: `${path.dirname(gcc)};${process.env.PATH ?? ''}` } });
  fs.writeFileSync(path.join(folder, 'source.txt'), `${sourceHash()}\n`);
} finally { fs.rmSync(temporary, { recursive: true, force: true }); }
