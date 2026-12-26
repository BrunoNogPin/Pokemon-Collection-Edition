import type { Language } from './settings';
import type { RegionId } from './world';

// Textos da aba Mapa: [português, inglês, espanhol, japonês].
const TABLE = {
  map: ['Mapa', 'Map', 'Mapa', 'マップ'],
  mapChampion: ['Campeão', 'Champion', 'Campeón', 'チャンピオン'],
  mapStarted: ['Jornada começada', 'Journey started', 'Viaje empezado', '冒険中'],
  mapUnvisited: ['Ainda não jogada', 'Not played yet', 'Aún sin jugar', 'まだ遊んでいない'],
  mapContinue: ['Continuar', 'Continue', 'Continuar', 'つづきから'],
  mapReady: ['Jogar', 'Play', 'Jugar', 'あそぶ'],
  mapMissing: ['Não adicionado', 'Not added', 'No añadido', '未追加'],
  mapReleaseOne: ['{count} lançamento', '{count} release', '{count} lanzamiento', '{count}作品'],
  mapReleases: ['{count} lançamentos', '{count} releases', '{count} lanzamientos', '{count}作品'],
  mapPlaces: ['Lugares visitados: {count}/{total}', 'Places visited: {count}/{total}', 'Lugares visitados: {count}/{total}', '訪れた場所：{count}/{total}'],
  hintTravel: ['Viajar', 'Travel', 'Viajar', '移動'],
  hintRegion: ['Ver a região', 'View region', 'Ver la región', '地方を見る'],
  hintPlaces: ['Lugares', 'Places', 'Lugares', '名所'],
  hintMapGames: ['Jogos', 'Games', 'Juegos', 'ゲーム'],
  hintGoGame: ['Ir para o jogo', 'Go to game', 'Ir al juego', 'ゲームへ'],
  hintWorld: ['Voltar ao mundo', 'Back to world', 'Volver al mundo', '世界へもどる'],
};

type Key = keyof typeof TABLE;
const column = (index: number) => Object.fromEntries(Object.entries(TABLE).map(([key, texts]) => [key, texts[index]])) as Record<Key, string>;
export const MAP_TEXTS = { 'pt-BR': column(0), en: column(1), es: column(2), ja: column(3) };

/** De onde cada região veio e, na ordem de world.ts, o nome e a lembrança de cada lugar. */
export const WORLD_TEXTS: Record<Language, Record<RegionId, { place: string; spots: [name: string, memory: string][] }>> = {
  'pt-BR': {
    kanto: { place: 'Inspirada na região de Tóquio, Japão', spots: [
      ['Silph Co.', 'A empresa que criou a Master Ball e que a Equipe Rocket invadiu.'],
      ['Torre Pokémon', 'O cemitério de Lavender. Com o Silph Scope, você descobre quem é o fantasma.'],
      ['S.S. Anne', 'Todo mundo procurou o Mew embaixo do caminhão ao lado do navio.'],
      ['Ilha Cinnabar', 'Os diários da mansão contam como nasceu o Mewtwo.'],
      ['Planalto Índigo', 'A casa da Elite dos Quatro.'],
    ] },
    johto: { place: 'Inspirada em Quioto e Osaka, Japão', spots: [
      ['Torre do Sino', 'Em Ecruteak, à espera do Ho-Oh. Ao lado fica a torre que pegou fogo.'],
      ['Lago da Fúria', 'Onde apareceu o Gyarados vermelho.'],
      ['Torre de Rádio', 'Goldenrod no ar, até a Equipe Rocket tomar os microfones.'],
      ['Ilhas Redemoinho', 'Lugia dorme nas cavernas sob estes redemoinhos.'],
      ['Monte Silver', 'No topo, em silêncio, Red espera por você.'],
    ] },
    hoenn: { place: 'Inspirada em Kyushu, Japão', spots: [
      ['Monte Chimney', 'O vulcão que a Equipe Magma e a Equipe Aqua disputaram.'],
      ['Sootopolis', 'A cidade dentro de uma cratera, palco de Groudon contra Kyogre.'],
      ['Centro Espacial', 'Os foguetes de Mossdeep, cidade de Tate e Liza.'],
      ['Pilar Celeste', 'Lá em cima, Rayquaza vigia o céu.'],
    ] },
    sinnoh: { place: 'Inspirada em Hokkaido, Japão', spots: [
      ['Pilar da Lança', 'O templo onde Dialga e Palkia foram chamados.'],
      ['Lago Acuity', 'O lar de Uxie, o ser do conhecimento.'],
      ['Lago Verity', 'O lar de Mesprit, o ser da emoção.'],
      ['Lago Valor', 'O lar de Azelf, o ser da vontade.'],
      ['Montanha Stark', 'Heatran dorme dentro deste vulcão.'],
    ] },
    hisui: { place: 'A Sinnoh do passado', spots: [
      ['Templo de Sinnoh', 'As colunas ainda estavam de pé.'],
      ['Monte Coronet', 'Foi aqui em cima que o céu se abriu.'],
      ['Lago Verity', 'O mesmo lago, séculos antes.'],
    ] },
    unova: { place: 'Inspirada em Nova York, Estados Unidos', spots: [
      ['Castelia', 'Arranha-céus, píeres e a fila do Casteliacone.'],
      ['Ponte Skyarrow', 'A travessia mais bonita da geração.'],
      ['Castelo Relíquia', 'Ruínas engolidas pela areia, com Volcarona no fundo.'],
      ['Torre Dragonspiral', 'A torre mais antiga de Unova, ligada a Reshiram e Zekrom.'],
    ] },
    kalos: { place: 'Inspirada na França', spots: [
      ['Torre Prisma', 'O coração de Lumiose e ginásio do Clemont.'],
      ['Palácio Parfum', 'Jardins, espelhos e um Furfrou perdido.'],
      ['Torre da Maestria', 'Em Shalour, onde se aprende a Mega Evolução.'],
      ['Pedras de Geosenge', 'As pedras escondem uma arma de três mil anos.'],
      ['Relógio de Anistar', 'O cristal rosa que marca as horas à beira-mar.'],
    ] },
    alola: { place: 'Inspirada no Havaí, Estados Unidos', spots: [
      ['Paraíso Aether', 'A ilha artificial da Lusamine, onde nem tudo é proteção.'],
      ['Ruínas do Conflito', 'O santuário de Tapu Koko, em Melemele.'],
      ['Vulcão Wela', 'A prova do Kiawe, com um Salazzle dominante.'],
      ['Monte Lanakila', 'O pico nevado que virou a Liga Pokémon.'],
      ['Altar de Poni', 'Aqui, o Cosmog mostrou o que podia virar.'],
    ] },
    galar: { place: 'Inspirada no Reino Unido', spots: [
      ['Torre Rose', 'O topo de Wyndon, onde o presidente Rose fez seus planos.'],
      ['Estádio de Wyndon', 'Leon, Charizard e a final do campeonato.'],
      ['Castelo de Hammerlocke', 'A cidade do Raihan, com uma usina logo abaixo.'],
      ['Gigante de Turffield', 'O desenho na colina lembra o Dia Mais Sombrio.'],
    ] },
    paldea: { place: 'Inspirada na Espanha e em Portugal', spots: [
      ['Área Zero', 'No fundo da Grande Cratera, o passado e o futuro se misturam.'],
      ['Academia', 'Em Mesagoza, onde começa a Caça ao Tesouro.'],
      ['Lago Casseroya', 'O falso dragão deste lago é menor do que parece.'],
      ['Levincia', 'Neon, transmissões ao vivo e a líder Iono.'],
    ] },
  },
  en: {
    kanto: { place: 'Inspired by the Tokyo area, Japan', spots: [
      ['Silph Co.', 'The company that made the Master Ball, and that Team Rocket took over.'],
      ['Pokémon Tower', 'Lavender Town’s graveyard. With the Silph Scope, you learn who the ghost is.'],
      ['S.S. Anne', 'Everyone looked for Mew under the truck next to this ship.'],
      ['Cinnabar Island', 'The mansion’s journals tell how Mewtwo was born.'],
      ['Indigo Plateau', 'Home of the Elite Four.'],
    ] },
    johto: { place: 'Inspired by Kyoto and Osaka, Japan', spots: [
      ['Bell Tower', 'In Ecruteak, waiting for Ho-Oh. The tower that burned down stands next to it.'],
      ['Lake of Rage', 'Where the red Gyarados appeared.'],
      ['Radio Tower', 'Goldenrod on the air, until Team Rocket took the microphones.'],
      ['Whirl Islands', 'Lugia sleeps in the caves beneath these whirlpools.'],
      ['Mt. Silver', 'At the summit, in silence, Red is waiting for you.'],
    ] },
    hoenn: { place: 'Inspired by Kyushu, Japan', spots: [
      ['Mt. Chimney', 'The volcano Team Magma and Team Aqua fought over.'],
      ['Sootopolis City', 'The city inside a crater, where Groudon faced Kyogre.'],
      ['Space Center', 'The rockets of Mossdeep, home of Tate and Liza.'],
      ['Sky Pillar', 'Up there, Rayquaza watches over the sky.'],
    ] },
    sinnoh: { place: 'Inspired by Hokkaido, Japan', spots: [
      ['Spear Pillar', 'The temple where Dialga and Palkia were summoned.'],
      ['Lake Acuity', 'Home of Uxie, the Being of Knowledge.'],
      ['Lake Verity', 'Home of Mesprit, the Being of Emotion.'],
      ['Lake Valor', 'Home of Azelf, the Being of Willpower.'],
      ['Stark Mountain', 'Heatran sleeps inside this volcano.'],
    ] },
    hisui: { place: 'The Sinnoh of the past', spots: [
      ['Temple of Sinnoh', 'Its pillars were still standing.'],
      ['Mount Coronet', 'It was up here that the sky split open.'],
      ['Lake Verity', 'The same lake, centuries earlier.'],
    ] },
    unova: { place: 'Inspired by New York, United States', spots: [
      ['Castelia City', 'Skyscrapers, piers and the line for a Casteliacone.'],
      ['Skyarrow Bridge', 'The most beautiful crossing of its generation.'],
      ['Relic Castle', 'Ruins swallowed by the sand, with Volcarona at the bottom.'],
      ['Dragonspiral Tower', 'Unova’s oldest tower, tied to Reshiram and Zekrom.'],
    ] },
    kalos: { place: 'Inspired by France', spots: [
      ['Prism Tower', 'The heart of Lumiose, and Clemont’s Gym.'],
      ['Parfum Palace', 'Gardens, mirrors and a lost Furfrou.'],
      ['Tower of Mastery', 'In Shalour, where Mega Evolution is taught.'],
      ['Geosenge Stones', 'These stones hide a three-thousand-year-old weapon.'],
      ['Anistar Sundial', 'The pink crystal that tells the time by the sea.'],
    ] },
    alola: { place: 'Inspired by Hawaii, United States', spots: [
      ['Aether Paradise', 'Lusamine’s artificial island, where not everything is about protection.'],
      ['Ruins of Conflict', 'Tapu Koko’s shrine, on Melemele.'],
      ['Wela Volcano', 'Kiawe’s trial, with a Totem Salazzle.'],
      ['Mount Lanakila', 'The snowy peak that became the Pokémon League.'],
      ['Altar on Poni', 'Here, Cosmog showed what it could become.'],
    ] },
    galar: { place: 'Inspired by the United Kingdom', spots: [
      ['Rose Tower', 'The top of Wyndon, where Chairman Rose made his plans.'],
      ['Wyndon Stadium', 'Leon, Charizard and the championship final.'],
      ['Hammerlocke Castle', 'Raihan’s city, with a power plant right below.'],
      ['Turffield Giant', 'The drawing on the hill recalls the Darkest Day.'],
    ] },
    paldea: { place: 'Inspired by Spain and Portugal', spots: [
      ['Area Zero', 'At the bottom of the Great Crater, past and future mix.'],
      ['Academy', 'In Mesagoza, where the Treasure Hunt begins.'],
      ['Casseroya Lake', 'This lake’s false dragon is smaller than it looks.'],
      ['Levincia', 'Neon, live streams and Gym Leader Iono.'],
    ] },
  },
  es: {
    kanto: { place: 'Inspirada en la zona de Tokio, Japón', spots: [
      ['Silph S.A.', 'La empresa que creó la Master Ball y que el Team Rocket invadió.'],
      ['Torre Pokémon', 'El cementerio de Pueblo Lavanda. Con el Scope Silph descubres quién es el fantasma.'],
      ['S.S. Anne', 'Todo el mundo buscó a Mew bajo el camión que hay junto al barco.'],
      ['Isla Canela', 'Los diarios de la mansión cuentan cómo nació Mewtwo.'],
      ['Meseta Añil', 'El hogar del Alto Mando.'],
    ] },
    johto: { place: 'Inspirada en Kioto y Osaka, Japón', spots: [
      ['Torre Campana', 'En Ciudad Iris, a la espera de Ho-Oh. Al lado está la torre que se quemó.'],
      ['Lago de la Furia', 'Donde apareció el Gyarados rojo.'],
      ['Torre Radio', 'Ciudad Trigal en el aire, hasta que el Team Rocket tomó los micrófonos.'],
      ['Islas Remolino', 'Lugia duerme en las cuevas bajo estos remolinos.'],
      ['Monte Plateado', 'En la cima, en silencio, Rojo te espera.'],
    ] },
    hoenn: { place: 'Inspirada en Kyushu, Japón', spots: [
      ['Monte Cenizo', 'El volcán que se disputaron el Equipo Magma y el Equipo Aqua.'],
      ['Arrecípolis', 'La ciudad dentro de un cráter, escenario de Groudon contra Kyogre.'],
      ['Centro Espacial', 'Los cohetes de Ciudad Algaria, la ciudad de Vito y Leti.'],
      ['Pilar Celeste', 'Allá arriba, Rayquaza vigila el cielo.'],
    ] },
    sinnoh: { place: 'Inspirada en Hokkaido, Japón', spots: [
      ['Columna Lanza', 'El templo donde invocaron a Dialga y a Palkia.'],
      ['Lago Agudeza', 'El hogar de Uxie, el ser de la sabiduría.'],
      ['Lago Veraz', 'El hogar de Mesprit, el ser de la emoción.'],
      ['Lago Valor', 'El hogar de Azelf, el ser de la voluntad.'],
      ['Montaña Dura', 'Heatran duerme dentro de este volcán.'],
    ] },
    hisui: { place: 'La Sinnoh del pasado', spots: [
      ['Templo de Sinnoh', 'Las columnas aún seguían en pie.'],
      ['Monte Corona', 'Fue aquí arriba donde se abrió el cielo.'],
      ['Lago Veraz', 'El mismo lago, siglos antes.'],
    ] },
    unova: { place: 'Inspirada en Nueva York, Estados Unidos', spots: [
      ['Ciudad Porcelana', 'Rascacielos, muelles y la cola del Porcehelado.'],
      ['Puente Saeta', 'La travesía más bonita de la generación.'],
      ['Castillo Ancestral', 'Ruinas tragadas por la arena, con Volcarona al fondo.'],
      ['Torre Duodraco', 'La torre más antigua de Teselia, ligada a Reshiram y Zekrom.'],
    ] },
    kalos: { place: 'Inspirada en Francia', spots: [
      ['Torre Prisma', 'El corazón de Luminalia y gimnasio de Lem.'],
      ['Palacio Cénit', 'Jardines, espejos y un Furfrou perdido.'],
      ['Torre Maestra', 'En Ciudad Yantra, donde se aprende la megaevolución.'],
      ['Piedras de Crómlech', 'Las piedras esconden un arma de tres mil años.'],
      ['Reloj Solar', 'El cristal rosa de Ciudad Fluxus que marca las horas junto al mar.'],
    ] },
    alola: { place: 'Inspirada en Hawái, Estados Unidos', spots: [
      ['Paraíso Æther', 'La isla artificial de Samina, donde no todo es protección.'],
      ['Ruinas de la Guerra', 'El santuario de Tapu Koko, en Melemele.'],
      ['Volcán Wela', 'La prueba de Kiawe, con un Salazzle dominante.'],
      ['Monte Lanakila', 'El pico nevado que se convirtió en la Liga Pokémon.'],
      ['Altar de Poni', 'Aquí, Cosmog mostró en qué podía convertirse.'],
    ] },
    galar: { place: 'Inspirada en el Reino Unido', spots: [
      ['Torre Rose', 'Lo más alto de Ciudad Puntera, donde Rose hizo sus planes.'],
      ['Estadio de Puntera', 'Lionel, Charizard y la final del campeonato.'],
      ['Castillo de Artejo', 'La ciudad de Roy, con una central eléctrica justo debajo.'],
      ['Gigante de Hoyuelo', 'El dibujo de la colina recuerda la Noche Oscura.'],
    ] },
    paldea: { place: 'Inspirada en España y Portugal', spots: [
      ['Área Zero', 'En el fondo del Gran Cráter, el pasado y el futuro se mezclan.'],
      ['Academia', 'En Ciudad Meseta, donde empieza la Búsqueda del Tesoro.'],
      ['Lago Cazola', 'El falso dragón de este lago es más pequeño de lo que parece.'],
      ['Ciudad Leudal', 'Neón, directos y la líder e-Nigma.'],
    ] },
  },
  ja: {
    kanto: { place: 'モデル：関東地方（日本）', spots: [
      ['シルフカンパニー', 'マスターボールを作った会社。ロケット団に占拠された。'],
      ['ポケモンタワー', 'シオンタウンのお墓。シルフスコープで幽霊の正体がわかる。'],
      ['サント・アンヌ号', '船のそばのトラックの下に、みんながミュウを探した。'],
      ['グレンじま', '屋敷の日記に、ミュウツー誕生のことが書かれている。'],
      ['セキエイこうげん', '四天王が待つ場所。'],
    ] },
    johto: { place: 'モデル：京都・大阪（日本）', spots: [
      ['スズのとう', 'エンジュシティでホウオウを待つ塔。となりには焼けた塔がある。'],
      ['いかりのみずうみ', '赤いギャラドスが現れた湖。'],
      ['ラジオとう', 'コガネシティから放送中。ロケット団に乗っ取られるまでは。'],
      ['うずまきじま', 'うずしおの下の洞窟で、ルギアが眠っている。'],
      ['シロガネやま', '頂上で、レッドが静かに待っている。'],
    ] },
    hoenn: { place: 'モデル：九州（日本）', spots: [
      ['えんとつやま', 'マグマ団とアクア団が争った火山。'],
      ['ルネシティ', '火口の中の街。グラードンとカイオーガがぶつかった。'],
      ['うちゅうセンター', 'フウとランの街、トクサネのロケット。'],
      ['そらのはしら', 'はるか上で、レックウザが空を見守っている。'],
    ] },
    sinnoh: { place: 'モデル：北海道（日本）', spots: [
      ['やりのはしら', 'ディアルガとパルキアが呼び出された神殿。'],
      ['エイチこ', '知識の神、ユクシーのすみか。'],
      ['シンジこ', '感情の神、エムリットのすみか。'],
      ['リッシこ', '意思の神、アグノムのすみか。'],
      ['ハードマウンテン', 'この火山の奥で、ヒードランが眠っている。'],
    ] },
    hisui: { place: '遠い昔のシンオウ', spots: [
      ['シンオウ神殿', 'まだ柱が立っていたころ。'],
      ['テンガン山', 'この上で、空が裂けた。'],
      ['シンジ湖', '同じ湖の、何百年も前の姿。'],
    ] },
    unova: { place: 'モデル：ニューヨーク（アメリカ）', spots: [
      ['ヒウンシティ', '高層ビルと波止場、そしてヒウンアイスの行列。'],
      ['スカイアローブリッジ', 'この世代でいちばん美しい橋。'],
      ['こだいのしろ', '砂にのまれた遺跡。いちばん奥にウルガモスがいる。'],
      ['リュウラセンのとう', 'イッシュ最古の塔。レシラムとゼクロムにゆかりがある。'],
    ] },
    kalos: { place: 'モデル：フランス', spots: [
      ['プリズムタワー', 'ミアレシティの中心で、シトロンのジム。'],
      ['パルファム宮殿', '庭園と鏡、そして迷子のトリミアン。'],
      ['マスタータワー', 'シャラシティにある、メガシンカを学ぶ場所。'],
      ['セキタイの石', '三千年前の兵器が、この石の下に隠されている。'],
      ['ヒャッコクの日時計', '海辺で時を告げる、ピンクの水晶。'],
    ] },
    alola: { place: 'モデル：ハワイ（アメリカ）', spots: [
      ['エーテルパラダイス', 'ルザミーネの人工島。保護だけが目的ではなかった。'],
      ['戦の遺跡', 'メレメレ島にある、カプ・コケコの聖地。'],
      ['ヴェラ火山', 'カキの試練。ぬしポケモンはエンニュート。'],
      ['ラナキラマウンテン', 'ポケモンリーグになった雪山。'],
      ['ポニの祭壇', 'コスモッグが、本当の姿を見せた場所。'],
    ] },
    galar: { place: 'モデル：イギリス', spots: [
      ['ローズタワー', 'シュートシティの頂上。ローズ委員長が計画を練った。'],
      ['シュートスタジアム', 'ダンデとリザードン、そして決勝戦。'],
      ['ナックルシティの城', 'キバナの街。すぐ下に発電所がある。'],
      ['ターフタウンの地上絵', '丘の絵は、ブラックナイトを伝えている。'],
    ] },
    paldea: { place: 'モデル：スペイン・ポルトガル', spots: [
      ['エリアゼロ', '大穴の底で、過去と未来が交わる。'],
      ['アカデミー', 'テーブルシティにある、宝探しの出発点。'],
      ['オージャの湖', 'この湖の「偽りの竜」は、見た目より小さい。'],
      ['ハッコウシティ', 'ネオンと生配信、そしてジムリーダーのナンジャモ。'],
    ] },
  },
};
