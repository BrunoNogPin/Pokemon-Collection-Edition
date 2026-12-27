// O que cada cheat faz e em que jogos ele existe, para a página Cheats das Configurações. Quem os aplica é cada motor:
// src/player/cheats.ts (Game Boy), electron/fulldex-options.cjs (GBA e DS) e electron/recomp-options.cjs (Let's Go).
import { catalog } from './catalog';
import type { Language } from './settings';

const GB1 = ['red', 'blue', 'yellow'];
const GB2 = ['gold', 'silver', 'crystal'];
const GBA = ['emerald', 'firered', 'leafgreen'];
const SINNOH = ['diamond', 'pearl', 'platinum'];
const JOHTO = ['heartgold', 'soulsilver'];
const UNOVA = ['black', 'white', 'black2', 'white2'];
const DS = [...SINNOH, ...JOHTO, ...UNOVA];
const LETS_GO = ['lets-go-pikachu', 'lets-go-eevee'];
const CLASSIC = [...GB1, ...GB2, ...GBA, ...DS];
const ALL = catalog.flatMap(group => group.games.map(game => game.id));

type Texts = readonly [pt: string, en: string, es: string, ja: string];
/** id: o mesmo dos textos cheat_…; bag e editor são do launcher, e valem em qualquer jogo. */
export const CHEAT_GUIDE: readonly { id: string; games: readonly string[]; what: Texts }[] = [
  { id: 'bag', games: ALL, what: ['No menu de pausa, em Mochila: escolha quantos quer de cada item e inclua os que você ainda não tem.', 'In the pause menu, under Bag: choose how many of each item you want and add the ones you do not have yet.', 'En el menú de pausa, en Mochila: elige cuántos quieres de cada objeto y añade los que aún no tienes.', 'ポーズメニューの「バッグ」で、道具の個数を決めたり、まだ持っていない道具を追加したりできます。'] },
  { id: 'editor', games: ALL, what: ['No Bank: mude nível, golpes, atributos e aparência de um Pokémon, ou crie um novo numa casa vazia.', 'In the Bank: change a Pokémon’s level, moves, stats and looks, or create a new one in an empty slot.', 'En el Bank: cambia el nivel, los movimientos, las características y el aspecto de un Pokémon, o crea uno nuevo en un hueco vacío.', 'バンクで、ポケモンのレベル・技・能力・見た目を変えたり、空いているマスに新しく作ったりできます。'] },
  { id: 'shiny', games: [...GB2, ...GBA, ...DS, ...LETS_GO], what: ['Todo Pokémon selvagem aparece brilhante, com as cores raras.', 'Every wild Pokémon appears shiny, in its rare colors.', 'Todo Pokémon salvaje aparece variocolor.', '野生のポケモンがすべて色違いで出現します。'] },
  { id: 'catch', games: [...GBA, ...DS], what: ['Qualquer Poké Bola captura na primeira tentativa.', 'Any Poké Ball catches on the first try.', 'Cualquier Poké Ball captura al primer intento.', 'どのボールでも一度で捕まえられます。'] },
  { id: 'hp', games: [...CLASSIC, ...LETS_GO], what: ['O seu Pokémon não perde vida nas batalhas.', 'Your Pokémon loses no HP in battle.', 'Tu Pokémon no pierde PS en combate.', 'バトルでこちらのHPが減りません。'] },
  { id: 'pp', games: [...CLASSIC, ...LETS_GO], what: ['Os golpes nunca acabam: usar um não gasta PP.', 'Moves never run out: using one spends no PP.', 'Los movimientos no se agotan: usarlos no gasta PP.', '技を使ってもPPが減りません。'] },
  { id: 'exp', games: [...GBA, ...DS], what: ['Os Pokémon ganham o dobro de experiência por batalha.', 'Pokémon earn twice the experience per battle.', 'Los Pokémon ganan el doble de experiencia por combate.', 'バトルでもらえる経験値が2倍になります。'] },
  { id: 'walls', games: CLASSIC, what: ['Anda por cima de tudo, até de paredes. Enquanto anda, segure o botão que o menu de pausa indica.', 'Walk over everything, even walls. While walking, hold the button shown in the pause menu.', 'Camina por encima de todo, incluso paredes. Al andar, mantén el botón que indica el menú de pausa.', '壁も通り抜けられます。歩くときは、ポーズメニューに出るボタンを押し続けてください。'] },
  { id: 'noWild', games: CLASSIC, what: ['Nenhum Pokémon selvagem aparece ao andar. Em Sinnoh, só enquanto você corre.', 'No wild Pokémon appears while walking. In Sinnoh, only while you run.', 'Ningún Pokémon salvaje aparece al andar. En Sinnoh, solo mientras corres.', '歩いても野生のポケモンが出なくなります。シンオウでは走っている間だけです。'] },
  { id: 'speed', games: SINNOH, what: ['O personagem anda mais rápido do que o normal.', 'Your character walks faster than usual.', 'El personaje camina más rápido de lo normal.', '主人公がいつもより速く歩きます。'] },
  { id: 'fly', games: [...GB1, ...GB2, ...GBA, ...JOHTO, ...UNOVA], what: ['Libera no mapa todas as cidades para viajar voando.', 'Unlocks every town on the map for flying.', 'Desbloquea en el mapa todas las ciudades para volar.', 'マップのすべての町へ「そらをとぶ」で行けます。'] },
  { id: 'eggs', games: [...GB2, ...GBA, ...DS], what: ['Os ovos da equipe chocam em poucos passos.', 'The eggs in your party hatch within a few steps.', 'Los huevos del equipo eclosionan en pocos pasos.', '手持ちのタマゴが数歩でかえります。'] },
  { id: 'money', games: [...CLASSIC, ...LETS_GO], what: ['Dinheiro no máximo, sempre.', 'Money always at its maximum.', 'Dinero siempre al máximo.', 'お金がいつも最大になります。'] },
  { id: 'badges', games: CLASSIC, what: ['Dá todas as insígnias. Elas ficam no jogo mesmo depois de desligar.', 'Gives every badge. They stay in the game even after you turn it off.', 'Da todas las medallas. Se quedan en el juego aunque lo desactives.', 'すべてのバッジを入手します。オフにしても残ります。'] },
  { id: 'dex', games: CLASSIC, what: ['Marca todos os Pokémon como capturados na Pokédex. Não dá para desfazer.', 'Marks every Pokémon as caught in the Pokédex. This cannot be undone.', 'Marca todos los Pokémon como capturados en la Pokédex. No se puede deshacer.', '図鑑ですべて捕まえたことになります。元には戻せません。'] },
  { id: 'tms', games: [...GB2, ...GBA, ...DS], what: ['Põe na mochila todos os TMs e HMs, os discos que ensinam golpes.', 'Puts every TM and HM, the discs that teach moves, in the bag.', 'Pone en la mochila todas las MT y MO, los discos que enseñan movimientos.', '技を教えるわざマシンとひでんマシンがすべてバッグに入ります。'] },
  { id: 'balls', games: [...GB1, ...GB2, ...GBA, ...SINNOH, ...JOHTO], what: ['Põe Master Balls na mochila, as que nunca falham.', 'Puts Master Balls, which never fail, in the bag.', 'Pone en la mochila Master Balls, que nunca fallan.', '必ず捕まるマスターボールがバッグに入ります。'] },
  { id: 'candies', games: [...GB1, ...GB2, ...GBA], what: ['Põe 99 Rare Candies na mochila: cada um sobe um nível.', 'Puts 99 Rare Candies in the bag: each one raises a level.', 'Pone 99 Caramelos Raros en la mochila: cada uno sube un nivel.', 'レベルが1上がるふしぎなアメが99個バッグに入ります。'] },
  { id: 'medicines', games: [...SINNOH, ...JOHTO, ...UNOVA, ...LETS_GO], what: ['Põe na mochila todos os remédios, com os Rare Candies junto.', 'Puts every medicine in the bag, Rare Candies included.', 'Pone en la mochila todas las medicinas, con los Caramelos Raros.', 'ふしぎなアメを含む回復の道具がすべてバッグに入ります。'] },
  { id: 'items', games: UNOVA, what: ['Põe todos os itens do jogo na mochila de uma vez.', 'Puts every item in the game in the bag at once.', 'Pone todos los objetos del juego en la mochila de una vez.', 'ゲームのすべての道具が一度にバッグに入ります。'] },
  { id: 'shinyHold', games: LETS_GO, what: ['Os selvagens aparecem brilhantes só enquanto você segura B.', 'Wild Pokémon appear shiny only while you hold B.', 'Los salvajes aparecen variocolor solo mientras mantienes B.', 'Bを押している間だけ、野生のポケモンが色違いになります。'] },
  { id: 'shinyPause', games: LETS_GO, what: ['O jogo para sozinho quando um brilhante aparece por perto.', 'The game stops by itself when a shiny appears nearby.', 'El juego se detiene solo cuando aparece un variocolor cerca.', '近くに色違いが出ると、ゲームが自動で止まります。'] },
  { id: 'perfect', games: LETS_GO, what: ['Todo Pokémon selvagem nasce com os atributos no máximo.', 'Every wild Pokémon is born with the best possible stats.', 'Todo Pokémon salvaje nace con las mejores características.', '野生のポケモンの個体値がすべて最高になります。'] },
  { id: 'combo', games: LETS_GO, what: ['Conta como se você já tivesse uma longa sequência de capturas: aparecem mais raros e brilhantes.', 'Counts as a long catch combo: more rare and shiny Pokémon appear.', 'Cuenta como una racha larga de capturas: aparecen más raros y variocolor.', '連続捕獲中とみなされ、珍しいポケモンや色違いが出やすくなります。'] },
  { id: 'catchItems', games: LETS_GO, what: ['Põe na mochila todas as Poké Bolas e as frutas de captura.', 'Puts every Poké Ball and catching berry in the bag.', 'Pone en la mochila todas las Poké Balls y bayas de captura.', 'すべてのボールと捕獲用のきのみがバッグに入ります。'] },
  { id: 'allTms', games: LETS_GO, what: ['Põe na mochila todos os TMs, os discos que ensinam golpes.', 'Puts every TM, the discs that teach moves, in the bag.', 'Pone en la mochila todas las MT, los discos que enseñan movimientos.', '技を教えるわざマシンがすべてバッグに入ります。'] },
  { id: 'allCandies', games: LETS_GO, what: ['Põe na mochila todos os doces, que aumentam os atributos.', 'Puts every candy, which raise stats, in the bag.', 'Pone en la mochila todos los caramelos, que suben las características.', '能力を上げるアメがすべてバッグに入ります。'] },
  { id: 'powerups', games: LETS_GO, what: ['Põe na mochila os itens que evoluem e fortalecem os Pokémon.', 'Puts the items that evolve and strengthen Pokémon in the bag.', 'Pone en la mochila los objetos que evolucionan y fortalecen a los Pokémon.', 'ポケモンを進化・強化する道具がバッグに入ります。'] },
  { id: 'battleItems', games: LETS_GO, what: ['Põe na mochila os itens usados durante as batalhas.', 'Puts the items used during battles in the bag.', 'Pone en la mochila los objetos que se usan en combate.', 'バトル中に使う道具がバッグに入ります。'] },
  { id: 'playPartner', games: LETS_GO, what: ['Você joga com a aparência de outro personagem.', 'You play with another character’s looks.', 'Juegas con el aspecto de otro personaje.', '別のキャラクターの姿で遊べます。'] },
];

const ORDER: Language[] = ['pt-BR', 'en', 'es', 'ja'];
export const cheatText = (id: string, language: Language) => CHEAT_GUIDE.find(cheat => cheat.id === id)?.what[ORDER.indexOf(language)] ?? '';
export const cheatsIn = (gameId: string) => CHEAT_GUIDE.filter(cheat => cheat.games.includes(gameId)).map(cheat => cheat.id);
