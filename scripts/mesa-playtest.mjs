// Mesa de playtest: abre uma cópia limpa do launcher (sem ROMs, saves ou configurações) e a comanda por HTTP,
// para o agente .claude/agents/ash.md usá-la só pelo que aparece na tela.
//   node scripts/mesa-playtest.mjs <pasta de trabalho vazia ou inexistente> [--com-saves] [--executavel]
// --com-saves: a coleção já configurada, com cópias dos saves (para o agente misty.md).
// --executavel: usa o programa montado por npm run package, e não os arquivos do projeto.
// Precisa de npm run build antes. Nada do projeto é alterado: os arquivos são copiados.
import http from 'node:http';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const S = path.resolve(process.argv[2] ?? '').replaceAll('\\', '/');
if (!process.argv[2] || (fs.existsSync(S) && fs.readdirSync(S).length > 0)) {
  console.error('Informe uma pasta vazia ou inexistente.');
  process.exit(1);
}
for (const folder of ['app', 'documentos', 'telas']) fs.mkdirSync(path.join(S, folder), { recursive: true });
const NAME = 'Pokemon Collection Launcher';
const packaged = process.argv.includes('--executavel');
if (packaged) { // só os arquivos do programa: a pasta pode ter a coleção da pessoa
  const personal = new Set(['Roms', 'saves', 'engines', 'music'].map(name => path.join(root, 'release', NAME, name)));
  fs.cpSync(path.join(root, 'release', NAME), path.join(S, 'app'), { recursive: true, filter: file => !personal.has(file) });
} else {
  for (const item of ['dist', 'electron', 'src/data', 'package.json', 'tools/savetool']) fs.cpSync(path.join(root, item), path.join(S, 'app', item), { recursive: true });
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(S, 'app', 'node_modules'), 'junction');
}
const collection = process.argv.includes('--com-saves');
if (collection) {
  fs.mkdirSync(path.join(S, 'app', 'saves'));
  for (const name of fs.readdirSync(path.join(root, 'saves'))) if (name.endsWith('.sav') || name === 'launcher-bank.json') fs.copyFileSync(path.join(root, 'saves', name), path.join(S, 'app', 'saves', name));
  fs.symlinkSync(path.join(root, 'Roms'), path.join(S, 'app', 'Roms'), 'junction'); // só leitura: "copiar" fica desligado
}
// "Documentos" da pessoa: jogos e saves com nomes comuns, e um arquivo que não serve.
const documents = {
  'amarelo.gbc': 'Roms/Pokemon - Yellow Version (UE) [C][!].gbc',
  'esmeralda.gba': 'Roms/Pokémon Emerald.gba',
  'fogo.gba': 'Roms/Pokémon Fire Red.gba',
  'meu save do amarelo.dat': 'saves-exemplos/Pokémon_Yellow/YELLOW/sav.dat',
  'save silver.dat': 'saves-exemplos/Pokémon_Silver/SILVER/sav.dat',
  'Pokemon Emerald.sav': 'saves-exemplos/Pokémon_Emerald/Pokemon Emerald.sav',
  'Pokemon FireRed.sav': 'saves-exemplos/Pokémon_Fire_Red/Pokemon FireRed.sav',
};
for (const [name, source] of Object.entries(documents)) if (fs.existsSync(path.join(root, source))) fs.copyFileSync(path.join(root, source), path.join(S, 'documentos', name));
fs.writeFileSync(path.join(S, 'documentos', 'notas.txt'), 'lista de compras');

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const app=await _electron.launch({executablePath:packaged?`${S}/app/${NAME}.exe`:require('electron'),args:['--disable-features=CalculateNativeWinOcclusion','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding',...(packaged?[]:[S+'/app']),`--user-data-dir=${S}/perfil`],cwd:S+'/app'});
let page=await app.firstWindow();
// Fora da área visível: não atrapalha quem está no computador nem é fechada por engano.
await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setSkipTaskbar(true);w.setPosition(-6000,0);w.blur()});
let n = 0;
const errors = [];
app.on('window',p=>{page=p;p.on('close',()=>{page=app.windows()[0]});});
page.on('pageerror',e=>errors.push(e.message));
await app.evaluate(({dialog,shell})=>{globalThis.pick=null;globalThis.asked='';dialog.showOpenDialog=async(_w,o)=>{globalThis.asked=JSON.stringify(o.filters??o.properties);const f=globalThis.pick;globalThis.pick=null;return{filePaths:f?[f]:[]}};shell.openPath=async p=>{globalThis.opened=p;return''}});
http.createServer(async(q,r)=>{let b='';for await(const c of q)b+=c;const out=[];
try{
for(const line of b.split('\n').filter(Boolean)){const [,cmd,arg='']=/^(\w+)\s*(.*)$/.exec(line);
 if(cmd==='tecla')await page.keyboard.press(arg);else if(cmd==='clique'){const [x,y]=arg.split(/[ ,]+/).map(Number);await page.mouse.move(x,y);await page.mouse.click(x,y)}
 else if(cmd==='arrasta'){const [x,y,a,b]=arg.split(/[ ,]+/).map(Number);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(a,b,{steps:12});await page.mouse.up();await page.waitForTimeout(900)}
 else if(cmd==='espera')await page.waitForTimeout(Math.min(8000,Number(arg)*1000));
 else if(cmd==='arquivo'){const f=S+'/documentos/'+arg;if(!fs.existsSync(f))throw new Error('esse arquivo ou pasta não existe');await app.evaluate((_e,p)=>{globalThis.pick=p},f.replaceAll('/','\\'))}
 else if(cmd==='copiar'&&!collection){fs.mkdirSync(S+'/app/Roms',{recursive:true});fs.cpSync(S+'/documentos/'+arg,S+'/app/Roms/'+arg,{recursive:true})}
 else if(cmd==='fim'){r.end('ok');await app.close();process.exit(0)} else throw new Error('ação desconhecida: '+cmd);await page.waitForTimeout(350)}
 const info=await app.evaluate(()=>{const x={abriuJanelaDeArquivos:globalThis.asked,abriuPasta:globalThis.opened};globalThis.asked='';globalThis.opened='';return x});if(info.abriuJanelaDeArquivos)out.push('O programa abriu uma janela de escolher '+(info.abriuJanelaDeArquivos.includes('openDirectory')?'uma pasta.':'arquivo.'));if(info.abriuPasta)out.push('O programa abriu a pasta: '+info.abriuPasta);
 }catch(e){out.push('ERRO: '+e.message)}
 const f=`${S}/telas/${String(++n).padStart(3,'0')}.png`;try{await page.screenshot({path:f})}catch(e){out.push('sem foto: '+e.message)}
 if(errors.length)out.push('ERROS INTERNOS: '+errors.splice(0).join(' | '));out.push('tela: '+f);r.end(out.join('\n')+'\n')}).listen(Number(process.env.PORTA ?? 8765),'127.0.0.1',()=>console.log('pronta'));
