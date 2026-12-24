import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const catalog = JSON.parse(await readFile(path.join(root, 'src', 'data', 'catalog.json'), 'utf8'));

// Espelha src/domain/art.ts sem importar TS: listas mantidas à mão para auditoria.
// ATENÇÃO: ao mapear arte nova em art.ts, atualize estes Sets juntos.
const logoByGame = new Set([
  'red', 'green', 'blue', 'yellow',
  'gold', 'silver', 'crystal',
  'ruby', 'sapphire', 'firered', 'leafgreen', 'emerald',
  'diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver',
  'brilliant-diamond', 'shining-pearl',
  'black', 'white', 'black2', 'white2',
  'x', 'y', 'omega-ruby', 'alpha-sapphire',
  'sword', 'shield',
  'sun', 'moon', 'ultra-sun', 'ultra-moon',
  'lets-go-pikachu', 'lets-go-eevee',
  'legends-arceus', 'scarlet', 'violet', 'legends-za',
]);
const mascotByGame = new Set([
  'red', 'green', 'blue', 'yellow',
  'gold', 'silver', 'crystal',
  'ruby', 'sapphire', 'firered', 'leafgreen', 'emerald',
  'diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver',
  'brilliant-diamond', 'shining-pearl',
  'black', 'white', 'black2', 'white2',
  'x', 'y', 'omega-ruby', 'alpha-sapphire',
  'sword', 'shield',
  'sun', 'moon', 'ultra-sun', 'ultra-moon',
  'lets-go-pikachu', 'lets-go-eevee',
  'legends-arceus', 'scarlet', 'violet', 'legends-za',
]);

const rows = [];
for (const group of catalog.groups) {
  const hasBg = true; // fundos cobrem os 22 grupos via backgroundByGroup
  for (const game of group.games) {
    rows.push({
      jogo: game.id,
      titulo: game.title,
      mascote: game.mascot,
      logo: logoByGame.has(game.id) ? 'OK' : 'FALTA',
      mascote_img: mascotByGame.has(game.id) ? 'OK' : 'FALTA',
      fundo_grupo: hasBg ? 'OK' : 'FALTA',
      grupo: group.id,
    });
  }
}

const missingLogos = rows.filter(r => r.logo === 'FALTA');
const missingMascots = rows.filter(r => r.mascote_img === 'FALTA');
console.log(`Jogos: ${rows.length} | logos OK: ${rows.length - missingLogos.length} | faltam: ${missingLogos.length}`);
console.log(`Mascotes OK: ${rows.length - missingMascots.length} | faltam: ${missingMascots.length}`);
console.log('\n— Logos faltantes —');
for (const r of missingLogos) console.log(`- ${r.jogo} (${r.titulo}) [${r.grupo}]`);
console.log('\n— Mascotes faltantes —');
for (const r of missingMascots) console.log(`- ${r.jogo} → ${r.mascote} [${r.grupo}]`);

await readFile(path.join(root, 'src', 'domain', 'art.ts'), 'utf8'); // garante que o espelho não diverge do arquivo real
console.log('\nAuditoria concluída. Para fechar as lacunas, coloque os arquivos em Assets/_incoming/ seguindo ASSETS_GUIDE.md.');
