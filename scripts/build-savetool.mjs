// Compila savetool/ para tools/savetool/savetool.exe. Sem o SDK do .NET 10, baixa o oficial para tools/dotnet.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = path.join(root, 'savetool');
const output = path.join(root, 'tools', 'savetool');
const program = path.join(output, 'savetool.exe');
const newest = Math.max(...readdirSync(source).filter(name => /\.(cs|csproj)$/.test(name)).map(name => statSync(path.join(source, name)).mtimeMs));
if (existsSync(program) && statSync(program).mtimeMs > newest) process.exit(0);

const run = (command, args) => {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
  if (result.status !== 0) {
    console.error('Não foi possível preparar o leitor de saves. O launcher abre, mas sem o card do treinador e o Bank.');
    process.exit(1);
  }
};
const dotnet = path.join(root, 'tools', 'dotnet', 'dotnet.exe');
if (!existsSync(dotnet)) {
  console.log('Baixando o SDK do .NET (cerca de 290 MB, só na primeira vez)...');
  const directory = path.dirname(dotnet);
  mkdirSync(directory, { recursive: true });
  const installer = path.join(directory, 'dotnet-install.ps1');
  const response = await fetch('https://dot.net/v1/dotnet-install.ps1');
  if (!response.ok) throw new Error(`Download falhou: ${response.status}`);
  writeFileSync(installer, Buffer.from(await response.arrayBuffer()));
  run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', installer, '-Channel', '10.0', '-InstallDir', directory, '-NoPath']);
}
console.log('Preparando o leitor de saves...');
run(dotnet, ['publish', source, '-c', 'Release', '-o', output, '--nologo', '-v', 'quiet']);
