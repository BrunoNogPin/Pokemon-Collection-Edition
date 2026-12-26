# Pokémon Collection Launcher

Um programa para Windows que reúne a sua coleção de jogos principais de Pokémon numa tela só: do Red ao Legends: Z-A, com abertura em tela cheia,
um menu de pausa único, Bank entre gerações, Pokédex, mapa-múndi e os cards de cada treinador.

> **Uso pessoal.** O launcher não traz, não baixa e não indica jogos, saves, chaves, firmware nem emulador de Switch. Você usa as cópias dos jogos que são suas.
> Pokémon é marca da Nintendo, Creatures e GAME FREAK, sem ligação com este projeto. O repositório é privado e contém artes de terceiros: não o torne público.

**Neste arquivo:** [o que é preciso](#o-que-é-preciso) · [começando](#começando) · [pastas](#pastas) · [tipos de arquivo](#tipos-de-arquivo) ·
[funções](#funções) · [controles](#controles) · [seus saves](#seus-saves) · [problemas comuns](#problemas-comuns) · [para mexer no código](#para-mexer-no-código)

## O que é preciso

- **Windows 10 ou 11, 64 bits.**
- **Game Boy, Advance e DS:** qualquer computador recente.
- **3DS e Switch:** placa de vídeo com Vulkan e, para os de Switch, 16 GB de memória. O projeto é testado num Ryzen 7 5700G com 16 GB e uma RTX 2060.
- **Espaço:** 1 GB para o launcher e os motores, mais os jogos. Cada jogo de Switch preparado ocupa de 6 a 18 GB; os de 3DS, cerca de 1,2 GB.

O executável não precisa de mais nada. Para abrir pelo código-fonte, instale o [Node.js](https://nodejs.org) 22 ou mais novo.

Na primeira vez, o launcher oferece instalar os **motores** (os programas que rodam os jogos). Eles vêm das páginas oficiais dos projetos e são conferidos antes de usar.

## Começando

1. **Abra o launcher.** Pelo executável, `Pokemon Collection Launcher.exe`; pelo código, clique duas vezes em `iniciar.bat`.
   O Windows pode avisar que o programa não é conhecido, porque ele não tem assinatura digital: "Mais informações" → "Executar assim mesmo".
2. **Ponha suas cópias dos jogos na pasta `Roms/`**, com qualquer nome. O launcher reconhece cada uma pelo conteúdo. Também dá para escolher o arquivo em Configurações (F1).
3. **Escolha o jogo e aperte Jogar.** Se faltar o motor, o launcher oferece instalar.
4. **Já tem um save?** Use "Usar um save que já tenho", abaixo de Jogar (tecla S, ou o botão View do controle).

**3DS e Switch têm um preparo na primeira vez**, porque o jogo é convertido para o PC. No 3DS leva de 10 a 15 minutos; no Switch, de 10 a 30, conforme o jogo e o
computador. Dá para continuar usando o launcher e até jogar outra coisa. Só não o feche: o andamento fica no alto da tela, e um aviso aparece quando terminar.
Da segunda vez em diante o jogo abre direto.

## Pastas

Tudo que é seu fica em quatro pastas, ao lado do programa. O launcher cria as que faltarem.

```
Pokemon Collection Launcher/
├── Roms/      suas cópias dos jogos (você põe)
├── saves/     seus saves, as caixas do Bank e as cópias de segurança
├── music/     músicas para a tela de escolha dos jogos (você põe, se quiser)
└── engines/   os motores e os jogos já preparados (o launcher cuida)
```

| Pasta | O que tem | Posso apagar? |
|---|---|---|
| `Roms/` | Um arquivo por jogo. Subpastas também valem | É o seu acervo: o launcher só lê |
| `saves/` | `<jogo>.sav`, estados salvos, Quick Resume e `launcher-bank.json` (as caixas do launcher) | **Não.** Faça cópias dela |
| `saves/backups/` | Cópias feitas antes de cada mudança num save | Sim, mas é a sua rede de segurança |
| `music/` | `.mp3`, `.ogg`, `.wav`, `.m4a` e `.flac` | Sim |
| `engines/` | Motores e, em `engines/recomp-data/`, os jogos de Switch preparados | Sim: instala e prepara tudo de novo |

O executável usa a coleção da pasta mais próxima, subindo a partir dele. Por isso o que está em `release/` usa a mesma `Roms/` e `saves/` do projeto.

As preferências ficam em `%APPDATA%\pokemon-collection-launcher`. Se o launcher estiver num HD e o Windows num SSD, os arquivos de abertura dos jogos
de Switch também vão para lá, para abrir mais rápido (só quando sobram 10 GB livres).

## Tipos de arquivo

### Jogos

| Console | Jogos | Arquivos aceitos |
|---|---|---|
| Game Boy e Game Boy Color | Red, Green, Blue, Yellow, Gold, Silver, Crystal | `.gb`, `.gbc` |
| Game Boy Advance | Ruby, Sapphire, Emerald, FireRed, LeafGreen | `.gba` |
| Nintendo DS | Diamond, Pearl, Platinum, HeartGold, SoulSilver, Black, White, Black 2, White 2 | `.nds` |
| Nintendo 3DS | X, Y, Omega Ruby, Alpha Sapphire, Sun, Moon, Ultra Sun, Ultra Moon | `.3ds`, `.cci`, `.cxi` |
| Nintendo Switch | Let's Go, Sword, Shield, Legends: Arceus, Scarlet, Violet, Legends: Z-A | `.nup`, ou a pasta já extraída, com `exefs` e `romfs` |
| Nintendo Switch | Brilliant Diamond, Shining Pearl | O que o seu emulador aceitar (escolhido em Configurações) |

- Arquivos `.zip`, `.rar` e `.7z` precisam ser extraídos antes.
- `.nsp` e `.xci` são cifrados: os motores não os leem. O launcher avisa e aceita um emulador seu para eles.
- Hacks de ROM e traduções funcionam se mantiverem a identificação do jogo original.

**Versões exigidas no Switch**, com a atualização incluída na cópia:

| Jogo | Versão |
|---|---|
| Scarlet e Violet | 4.0.0 |
| Legends: Z-A | 1.0.0, 2.0.0, 2.0.1 ou 2.0.2 |
| Let's Go, Pikachu! e Eevee! | 1.0.0 ou 1.0.2 |
| Legends: Arceus | 1.1.1 |
| Sword e Shield | 1.3.2 |

### Saves

| De onde vem | Arquivo |
|---|---|
| Game Boy, Advance e DS | `.sav`, ou `.dsv` do DeSmuME |
| 3DS | `main`, o arquivo do save |
| Switch | `main` ou `savedata.bin` |

O launcher confere se o save é daquele jogo, guarda o que você tinha e só então troca.

## Funções

**Jogos.** Linha do tempo com todos os jogos, cores e arte próprias, e o card do treinador: tempo, insígnias, dinheiro, equipe e, para quem terminou, a equipe do Hall da Fama.

**Menu de pausa único** (Start ou Esc), igual do Game Boy ao Switch:

- equipe e, até o DS, os Pokémon que aparecem na área;
- mochila, caixas e Pokédex;
- estados salvos e velocidade, nos jogos que permitem;
- todos os ajustes do jogo: imagem, som, controles e jogabilidade.

**Quick Resume.** Ao fechar, o jogo volta de onde parou (Game Boy ao DS, e os de 3DS menos Sun e Moon).

**Bank.** Leva Pokémon de um jogo para outro, inclusive para gerações anteriores, com aviso do que muda. Tem caixas próprias sem limite e a ficha
completa: golpes com tipo e força, IVs, EVs, natureza, habilidade, item e o jogo em que foi encontrado.

**Pokédex.** Soma todos os seus saves, ou mostra a de cada jogo na ordem da região.

**Mapa.** Mapa-múndi com as regiões, 44 lugares famosos e os Pokémon dos seus saves passeando por eles.

**Imagem.** Tela larga nos jogos de Advance, DS e 3DS. **Quadros extras** nos de 3DS e Switch, para mais fluidez. No Switch, um contador
mostra os dois números: os quadros do jogo e os que chegam à tela.

**Cheats.** Vêm **desligados**. Ligue para todos em Configurações → Meus jogos, ou só para um, na página dele. Com eles ligados, o menu de pausa ganha
as trapaças do jogo e "Adicionar itens na mochila", de um em um ou até o máximo. Itens-chave ficam de fora, para não travar a história.
No 3DS e no Switch, o jogo reabre no último save para receber os itens.

**Também:** quatro idiomas (português, inglês, espanhol e japonês), controle estilo padrão ou Nintendo, tamanho da interface e música de fundo sua.

### O que cada console tem

| | GB e GBC | GBA | DS | 3DS | Switch |
|---|---|---|---|---|---|
| Menu de pausa do launcher | ✓ | ✓ | ✓ | ✓ ¹ | ✓ ² |
| Quick Resume e estado salvo | ✓ | ✓ | ✓ | ✓ ¹ | — |
| Pokémon da área | ✓ | ✓ | ✓ | — | — |
| Trapaças do jogo | ✓ | ✓ ³ | ✓ | — | — |
| Itens na mochila | ✓ | ✓ | ✓ | ✓ ¹ | ✓ ² |
| Quadros extras | — | — | — | ✓ ¹ | ✓ ² |

¹ Menos Sun e Moon, que rodam no Azahar. ² Menos Brilliant Diamond e Shining Pearl, que rodam no emulador que você escolher. ³ Emerald, FireRed e LeafGreen.

## Controles

| Ação | Teclado | Controle |
|---|---|---|
| Navegar | Setas | Direcional ou analógico |
| Confirmar / voltar | Enter / Esc | A / B |
| Trocar de aba | V e B, ou Q e E | LB e RB |
| Ficha e Pokédex | P | X |
| Configurações | F1 | Start |
| Abrir do início | R | Y |
| Usar um save que já tenho | S | View (Select) |
| Tela cheia | F11 | — |
| Menu de pausa, dentro do jogo | Esc | Start |

Todo jogo aceita qualquer controle que o Windows reconheça. O estilo Nintendo (A à direita) e a troca de cada botão estão em Configurações e no menu de pausa.

## Seus saves

- Ficam em `saves/`, fora do Git, e nunca saem do seu computador.
- Antes de qualquer mudança (Bank, itens, importação), o save é copiado para `saves/backups/launcher/`.
- O Bank confere o resultado antes de gravar: nenhum Pokémon some ou se repete. Se faltar luz no meio, pode haver um repetido, nunca um perdido.
- **Para voltar a um save antigo:** feche o jogo e importe o arquivo de `saves/backups/` com "Usar um save que já tenho".
- **Sun e Moon** são a exceção: o save fica na pasta do Azahar.

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| O jogo não aparece como disponível | Confira a extensão nas tabelas acima e se o arquivo está extraído. Em Configurações → Meus jogos, o launcher diz o que há de errado |
| "Preparando" parece parado | O fim é a parte mais lenta. Se o launcher for fechado no meio, o preparo continua de onde estava na próxima vez |
| O jogo de Switch abre devagar | A primeira abertura depois do preparo, ou de um driver de vídeo novo, é mais lenta. Um SSD com 10 GB livres ajuda bastante |
| O jogo de Switch engasga | No menu de pausa: Resolução "Dinâmica" e, se precisar, menos sombras. Se ainda engasgar a 60 fps, volte para 30. Os quadros extras ajudam quando o jogo já mantém 30 |
| O jogo não voltou de onde parou | O save mudou desde então (Bank, itens ou importação). Ele abre pelo save, que é o mais novo |

Os registros de erro dos jogos de Switch ficam em `engines/recomp-data/<jogo>/logs/launcher.log`.

## Para mexer no código

Electron e React com TypeScript; a leitura dos saves é um programa em C# sobre o PKHeX.Core. Como tudo funciona por dentro, as decisões e o que falta
estão em [`PLANEJAMENTO.md`](PLANEJAMENTO.md); as artes, em [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md); as mudanças de cada versão, em [`VERSOES.md`](VERSOES.md).

| Comando | O que faz |
|---|---|
| `npm install` | Instala o que o projeto usa |
| `npm start` | Monta e abre o launcher |
| `npm test` | Testes das regras |
| `npm run test:e2e` | Testes das telas, no navegador |
| `npm run test:desktop` | Abre o programa de verdade e confere o básico |
| `npm run package` | Monta o executável em `release/` |
| `npm run savetool:build` | Compila o leitor de saves (baixa o SDK do .NET, se faltar) |
| `node scripts/build-shim.mjs` | Refaz as pontes com os jogos, e o acelerador do preparo, depois de mexer em `electron/shim/` ou `electron/gerador/` |

| Pasta do código | O que tem |
|---|---|
| `electron/` | Janela, abertura dos jogos, motores, preparo (com o acelerador, em `gerador/`) e as pontes com eles (`shim/`) |
| `src/` | As telas, os textos nos quatro idiomas e o catálogo |
| `savetool/` | Leitura e alteração dos saves (C#) |
| `Assets/` | Artes originais |
| `scripts/`, `tests/` | Ferramentas do projeto e testes das telas |

### Projetos que tornam isto possível

mGBA, FullDex, Azahar, PokeV-Recomp, ZA Recomp, AnotherLetsGoRecomp, PL:A Recomp, SwSh Recomp, PKHeX.Core, PokeAPI, pokesprite, HOMESprites, Real-ESRGAN, SDL, Electron e React.
Cada um tem a própria licença; os motores são baixados das páginas dos autores, sem alteração nos arquivos distribuídos por eles.
