# Pokémon Collection Launcher — Planejamento

> Fonte da verdade do projeto: como ele funciona hoje e o que falta. Atualizado em 26/12/2026.
> Requisitos originais do autor: [`Ideia.txt`](Ideia.txt) (preservar). O que mudou em cada versão: [`VERSOES.md`](VERSOES.md).
> Relatos antigos ficam no histórico do Git, não aqui.

## Como rodar

- `iniciar.bat`: abre o aplicativo. Só monta de novo quando algo mudou (`scripts/build-needed.mjs`), e a janela preta se fecha sozinha. Precisa de Node.js.
- `npm test` · `npm run test:e2e` · `npm run test:desktop` · um jogo de verdade: `node scripts/testa-jogo.mjs <jogo> <pasta de trabalho>`
- ROMs: pasta `Roms/` (reconhecidas pelo cabeçalho) ou escolhidas em Configurações (F1).

- **Executável:** `npm run package` monta `release/Pokemon Collection Launcher/` (com o `.exe`) e o `.zip` para um release. Só entram arquivos do
  launcher: o script recusa saves, ROMs, motores e músicas. A coleção (`Roms/`, `saves/`, `engines/`, `music/`) é a da pasta mais próxima, subindo a partir
  do `.exe`; sem nenhuma, fica ao lado dele (`electron/folders.cjs`). Por isso o de `release/` já usa a coleção do projeto. As configurações são as mesmas.
  O `.exe` não tem assinatura digital: o Windows avisa na primeira abertura. O `.zip` leva as artes de terceiros: vale para ele a regra do repositório privado.

## Regras do projeto

- O launcher não distribui, baixa nem indica jogos, chaves, firmware ou emulador de Switch. Os motores vêm dos releases oficiais.
- O repositório é **privado** e contém artes de terceiros: não pode ser tornado público. Saves, ROMs, motores e músicas não sobem.
- Público leigo: sem jargão nas telas. Interface em PT-BR, inglês, espanhol e japonês.
- `contextIsolation` ativo, sem `nodeIntegration`; programas abertos sem shell, com argumentos em array.
- Testes que abrem jogos usam cópias, nunca os saves da pessoa.

## Código

| Lugar | O que tem |
|---|---|
| `electron/main.cjs`, `preload.cjs` | Janela, canais e abertura dos jogos |
| `electron/launch.cjs`, `roms.cjs`, `engines.cjs` | Escolha do motor, reconhecimento de ROMs, instalação (versão e SHA-256 fixados) |
| `electron/overlay.cjs`, `shim.cjs`, `shim/` | Menu de pausa sobre os jogos e a ponte com eles |
| `electron/n3ds.cjs`, `recomp.cjs`, `nup.cjs`, `fast-cache.cjs` | Jogos de 3DS e de Switch |
| `electron/player.cjs`, `src/player/` | Jogos de GB e GBC, e o menu de pausa |
| `electron/trainers.cjs`, `savetool/` (C#) | Leitura e alteração dos saves |
| `src/` | Interface React. Catálogo em `src/data/catalog.json`, textos em `src/domain/i18n*.ts` |
| `src/domain/world.ts`, `habitat.ts`, `i18nMap.ts` | Aba Mapa: regiões, lugares famosos, contornos, textos e onde cada Pokémon anda (terra, água ou ar). As sombras das regiões não visitadas saem de `node scripts/build-map-shades.mjs` |
| `Assets/_standard/` | Artes originais: ver [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md) |

`src/data/catalog.json` é gerado de `Pokemon_Main_Core_Games.md` por `npm run catalog:generate`: mude o texto lá, não no JSON.

## Como os jogos abrem

| Jogos | Motor | Save em `saves/` |
|---|---|---|
| Gerações 1 e 2 | mGBA dentro do launcher (`@thenick775/mgba-wasm` 2.7.1) | Sim (`<nome-da-rom>.sav`) |
| Ruby, Sapphire, Emerald, FireRed, LeafGreen | FullDex v1.9.3 (`--rom`, widescreen) | Sim |
| Diamond, Pearl, Platinum, HG, SS, Black, White, B2, W2 | FullDex (tela widescreen) | Sim |
| X, Y, Omega Ruby, Alpha Sapphire, Ultra Sun, Ultra Moon | FullDex (parte de 3DS) | Sim, copiado na abertura e no fechamento |
| Sun, Moon | Azahar 2127.1.1 (o FullDex não os suporta) | Não: o Azahar usa a pasta dele |
| Scarlet, Violet | PokeV-Recomp v0.26.0 | Sim, copiado na abertura e no fechamento |
| Legends: Z-A | ZA Recomp v0.1.33 | Sim, copiado na abertura e no fechamento |
| Let's Go, Pikachu!/Eevee! | AnotherLetsGoRecomp v0.8.0 | Sim, copiado na abertura e no fechamento |
| Legends: Arceus | PL:A Recomp v1.5.0 | Sim, copiado na abertura e no fechamento |
| Sword, Shield | SwSh Recomp v0.3.3 | Sim, copiado na abertura e no fechamento |
| Brilliant Diamond, Shining Pearl | o emulador que a pessoa escolher | Não: o Bank mexe na cópia importada |

- **Emulador próprio** em Configurações continua valendo para qualquer jogo; nesse caso não há menu do launcher nem Quick Resume.
- **Importar um save:** "Usar um save que já tenho" abaixo de Jogar, ou Configurações → Meus jogos → jogo. Aceita `.dsv` do DeSmuME, confere se é do
  jogo certo e guarda o anterior em `saves/backups/launcher/`.

### Uma janela só

O launcher fica na tela de carregamento até o jogo ter imagem, some, e volta antes de o jogo fechar. A janela do jogo nasce escondida e usa o nome, o
ícone e o lugar do launcher na barra de tarefas. Azahar, melonDS e emuladores escolhidos à mão não têm ponte: neles o launcher se minimiza após 3 segundos.
Com um jogo aberto, o launcher não reage a teclado, controle nem mouse.

**Tela cheia** é uma só: a do launcher e a dos jogos andam juntas, e F11 alterna nos dois. Com o menu de pausa aberto, Alt+Tab esconde o menu junto com o jogo.

### GB e GBC (no próprio launcher)

- O estado fica em `saves/<rom>.state`; carregar um estado não troca o `.sav`. O save da sessão anterior fica em `saves/backups/*.anterior.sav`.
- **Pokédex e trapaças** (`src/player/memory.ts`, `cheats.ts`): lidas e escritas na memória do jogo, com endereços do projeto pret. Andar pelas paredes
  para nas bordas do mapa (sair dele travava o jogo).

### GBA e DS (FullDex)

- `electron/fulldex-config.cjs` grava `saves/ssrecomp.cfg` antes de abrir: desliga avisos e os HUDs de equipe e mapa (cobrem os nomes na batalha).
- **Widescreen e segunda tela no DS:** precisa de `--funcs data/funcs/<código>.txt` e `--jit` (`launch.cjs`); HeartGold e SoulSilver têm a tabela embutida.
  Para a tela de toque, o analógico direito move um cursor e o gatilho esquerdo toca.
- **Widescreen no GBA** vale no mapa; abertura, caixas e outras telas têm faixas dos lados. É do FullDex.
- **Pontos que o FullDex não guarda no GBA:** ele toma um ponto retomado numa tela estreita por "sem widescreen" e deixa de guardar o Quick Resume até
  fechar. Avisa em `game.log` ("not kept as the automatic state"); `overlay.cjs` lê isso (`watchPoint`) e, ao fechar, salva pela vaga manual, devolve a
  vaga como estava e grava o ponto como automático (`keepPoint`, `writeAutomatic`). Na abertura não há progresso: o jogo recomeça.
- Mudar o formato da imagem no GBA pode reabrir no último save: o estado só serve na mesma largura. O menu avisa.

- **Pokémon seguidor no GBA** usa as figuras da ROM de HeartGold ou SoulSilver, que o FullDex só procura na pasta dele: `lendFollowers` deixa lá um atalho.
  Precisa do widescreen ligado, e o Pokémon aparece a partir do primeiro passo. Conferido no Emerald.

### 3DS (FullDex)

- `n3ds.cjs` cria `engines/fulldex/pokemon-ds-wide/3ds/<título>/` e monta o código **uma vez** (10 a 15 minutos, cerca de 1,2 GB).
- As ROMs de Ultra Sun e Ultra Moon não são criptografadas: só a marca do cabeçalho está trocada, e o launcher corrige esse byte ao abrir.
- `launcher.state` (Quick Resume) e `launcher-manual.state` (Salvar estado) têm cerca de 150 MB cada, separados dos espaços da pessoa.

### Switch (recompilados)

Programas de código aberto (MIT) que montam o jogo no PC a partir da cópia da pessoa. O launcher baixa só o programa.

| Jogo | Projeto | Versão do jogo |
|---|---|---|
| Scarlet, Violet | `didslima/PokeV-Recomp` | 4.0.0 |
| Legends: Z-A | `Hexveil404/PokeZ-ARecomp` | 1.0.0, 2.0.0, 2.0.1, 2.0.2 |
| Let's Go, Pikachu!/Eevee! | `WeslieDE/AnotherLetsGoRecomp` | 1.0.0, 1.0.2 |
| Legends: Arceus | `MrWifi1143/PLA-Recomp` | 1.1.1 |
| Sword, Shield | `raulzrrs/swsh-recomp` | 1.3.2 |

- **Cópia aceita:** `.nup`, ou a pasta extraída (`exefs` e `romfs`, com a atualização aplicada) dentro de `Roms/`. As duas já estão abertas, sem chaves.
  `.xci` e `.nsp` são cifrados: o launcher pede outra cópia ou usa o emulador escolhido. Cópia de outro jogo ou versão é recusada na hora.
- **`.nup` em Let's Go, Arceus, Sword e Shield:** os programas só leem a pasta, então `nup.cjs` abre o arquivo antes, em
  `engines/recomp-data/<jogo>/origem/`, apagada no fim. Cada arquivo é conferido pelo SHA-256. Só em Sword e Shield a DLC vai para `extracted/aoc/<ID>/`.
- **Z-A 2.0.1:** o ZA Recomp não a lista, mas os endereços que ele usa têm o mesmo código da 2.0.2. O launcher troca, só na cópia de trabalho, os 8
  primeiros bytes do ID de compilação (`SAME_ADDRESSES`, em `roms.cjs`). O `.nup` não é alterado.
- **Preparo único:** 10 a 40 minutos e de 6 a 18 GB por jogo, em `engines/recomp-data/<jogo>/` (até o dobro durante o preparo quando o `.nup` é aberto
  antes). Refeito se a cópia ou o motor mudar. Sword e Shield não têm preparo por comando: a janela do programa fica oculta (`LARECOMP_SETUP_DIR`).
- **Save:** vale o mais novo entre `saves/<jogo>.sav` e o da pasta do jogo; o outro vai para `saves/backups/launcher/`.
- **Cache no SSD:** ao abrir, esses jogos leem milhares de arquivos pequenos (`cache/`, 1,3 GB no Z-A). Com o launcher num HD e o Windows num SSD,
  `fast-cache.cjs` passa a pasta para `%APPDATA%/pokemon-collection-launcher/cache-switch/<jogo>` quando o jogo fecha e deixa um atalho no lugar.
  Precisam sobrar 10 GB no SSD. No Z-A, a preparação caiu de 133 para 11 segundos.
- **Programas que se reabrem:** Let's Go, Arceus e Sword/Shield às vezes acham ocupado o endereço de memória de que precisam. `LARECOMP_REEXEC=20` impede
  o processo solto, e o launcher tenta de novo. No Arceus, a "Tela de título" também reabre o programa: o launcher espera o último fechar.
- **Quadros extras:** o Let's Go tem gerador próprio; nos outros quem gera é a ponte (`shim/framegen.h` e `framegen.comp`), entre cada dois quadros prontos. Só
  liga quando a tela mostra o dobro dos quadros do jogo. Fica em `launcher.ini`, ao lado do `larecomp.ini`. Custa meio quadro de atraso nos botões, e em
  giros rápidos de câmera as letras fixas da tela tremem de leve. No 3DS, a opção é do FullDex (30 para 60 quadros).
- **Diagnóstico:** `engines/recomp-data/<jogo>/logs/launcher.log`. O ZA Recomp não dá suporte a launchers de terceiros: antes de relatar um erro lá,
  repetir abrindo o `lasrecomp.exe` direto.
- **Avaliados e deixados de fora:** `raulzrrs/letsgo-recomp`, `voerasdotcom/swsh-recomp`, `itskimo/LodeStar-Recomp`, `gabrielsem16-bot/PokeZ-ARecomp`
  (cópia parada) e Tera Recomp (exige chaves e firmware). Brilliant Diamond e Shining Pearl não têm recompilado para Windows.

## Menu de pausa único

O mesmo menu (`src/player/PauseMenu.tsx`) em todos os jogos, menos Sun e Moon (Azahar). Abre com Start ou Esc. O jogo parado aparece no meio; à esquerda fica
a equipe, e LB/RB (Q/E) alternam com os Pokémon da área. ← entra nos cartões e A abre a ficha (Resumo e Batalha).

- **Ponte (`electron/shim/`):** uma DLL nossa no lugar da SDL de cada motor (`SDL2.dll` no FullDex, `SDL3.dll` nos de Switch), que repassa tudo à original,
  guardada ao lado. Ela para o jogo e avisa o launcher por um pipe; o menu é uma janela por cima. As duas vêm prontas no repositório: depois de mexer no
  código, `node scripts/build-shim.mjs` as refaz (usa o gcc do FullDex e os cabeçalhos e o compilador de shaders do Khronos, em `tools/vulkan/`), e um teste acusa se alguém esquecer. Sem a ponte, o jogo abre com o menu dele.
- **Start do jogo:** GB, GBC e GBA usam X no Xbox, □ no PlayStation, Enter no teclado. No Switch, segurar o Start aperta o + do jogo.
- **Configurações do FullDex** (`fulldex-options.cjs`): ele só as lê ao abrir. Ao fechar o menu, o jogo reabre no mesmo ponto (cerca de 1 segundo).
  O volume muda na hora (`saves/launcher-options.json`).
- **Configurações dos recompilados** (`recomp-options.cjs`): as opções que cada programa tem, gravadas no `larecomp.ini`. Valem na hora; as que pedem
  reabertura avisam. Trocar botões também é no menu do launcher (`engine-controls.cjs`).
- **Os menus dos programas não abrem mais** por tecla nem por botão: tudo o que serve ao jogo está no menu do launcher. Só os mods continuam de fora.
- **Equipe, área, mochila e caixas** (`TeamSide.tsx`, `BagAndBoxes.tsx`, `savetool/Companion.cs`): só para consulta. Lê a memória do jogo ou, no 3DS e no
  Switch, o último save.
- **Só aparece o que o jogo pode mostrar:** sem a aba de Pokémon da área no 3DS e no Switch, e sem Trapaças onde não há nenhuma.
- **Limites:** o 3DS não tem trapaças; o Switch não tem estados salvos, avanço rápido, trapaças nem Quick Resume.
- **Fora por decisão do autor:** Fly e conquistas.
- **Fora do menu do launcher:** todos os ajustes e botões estão nele, mas estas ferramentas do FullDex ainda não: 10 espaços de estado (há um), desfazer o
  carregamento, voltar no tempo, próximo chefe e vantagens de tipo, registro de Nuzlocke e restaurar backup do save. E os mods dos jogos de Switch.

### Quick Resume

Ao fechar pelo menu ou pela janela, o jogo volta de onde parou. `saves/launcher-resume.json` guarda o SHA-1 do save: se ele mudou (Bank, importação), o jogo
abre do início. "Abrir do início" fica abaixo de Continuar. Vale para GB, GBC, GBA, DS e 3DS pelo FullDex.

## Card do treinador, Bank e Pokédex

- `savetool/` (PKHeX.Core 26.12.2, GPL-3.0). `scripts/build-savetool.mjs` compila para `tools/savetool/` e, se faltar, baixa o SDK do .NET 10.
- **Bank:** dois lugares lado a lado (jogos ou caixas do launcher). Também manda para jogos mais antigos: o Pokémon é adaptado e a tela avisa antes o que
  muda; os adaptados não são "oficiais" para uso online. Espécie que não existe no destino é recusada.
- **Caixas do launcher:** sem limite, em `saves/launcher-bank.json`, no formato original de cada Pokémon.
- **Segurança:** saves copiados para `saves/backups/launcher/` antes da primeira troca e a cada 5 minutos; nenhum Pokémon pode sumir ou se repetir; o
  resultado é relido antes de gravar; o destino é gravado primeiro (uma queda duplica, nunca apaga); nada muda com um jogo aberto.
- **Pokédex:** soma os saves e as caixas, e abre também a de cada jogo na ordem regional (`regionalDex.json`, dados da PokeAPI, BSD-3).
- **Campeão:** card dourado com a equipe do Hall da Fama. Sun a Ultra Moon só guardam as espécies; Black/White mostram "História concluída".
- **Let's Go:** a equipe são casas das caixas, e o Bank recusa mexer nela (`PARTY_SHARED`). **Insígnias** no Switch: só Sword e Shield.
- Ícones: `pokesprite-images` (MIT) até a 8ª geração; a 9ª fica em `Assets/_standard/icones-gen9`, em pixel art gerada em folhas de 40 e cortada por `scripts/cut-icon-sheet.mjs` (31 têm versão brilhante; os outros usam a comum). Itens que o pacote não tem ficam em `Assets/_standard/icones-itens`, convertidos para pixel art por `scripts/pixel-icons.mjs`. Tudo em pixel art: não misturar ilustração suave. Item sem figura mostra um saquinho. As frutas Hyper da DLC do Legends: Z-A têm mesmo as cores opostas às das comuns (a Hyper Sitrus é azul): não "corrigir".

## Visual e som

- **Cores por jogo** em `src/domain/theme.ts` (um teste confere se os textos são legíveis). **Peças comuns** em `src/ui.css`, `ui.tsx`, `MenuView.tsx`, `MonCard.tsx`.
- **Tamanhos** em `rem`, que acompanha a tela vezes o tamanho escolhido (60% a 160%; o 100% de hoje é o antigo 80%). `src/domain/fit.ts` marca as janelas apertadas.
- **Som ao navegar** sintetizado em `src/domain/audio.ts`. A música toca só na seleção de jogos, com arquivos da pessoa em `music/`.
- O idioma do launcher não muda o do jogo (vem da ROM). O japonês não foi revisado por falante nativo.

## Equipe de agentes

Em `.claude/agents/`, com nomes de gente da franquia (escolha do autor):

| Agente | Papel | Ferramenta |
|---|---|---|
| Ash | Usuário leigo: acha onde uma pessoa comum trava | `node scripts/mesa-playtest.mjs <pasta vazia>` |
| Misty | Fã veterana: propõe melhorias. Nada é feito sem a aprovação do autor | a mesma, com `--com-saves` |
| Professor Carvalho | Valida as ROMs e confere se um teste mexeu em arquivos da pessoa | `scripts/valida-roms.mjs`, `scripts/guarda-saves.mjs` |
| Brock | Revisa o código atrás de defeitos; não altera nada | — |
| Gary | Abre um jogo de cada console e confere menu, tela cheia e controle | `scripts/testa-jogo.mjs <jogo> <pasta>` |
| Jenny | Limpa e otimiza o código; fora do Git, só lista as sobras | — |
| Bill | Fecha uma versão e sobe para o GitHub, só quando o autor manda | `scripts/publica-versao.mjs` |

**GitHub:** `BrunoNogPin/Pokemon-Collection-Launcher` (privado, branch `main`). O script recusa repositório público, arquivo proibido em qualquer commit novo,
arquivo acima de 50 MB e alteração sem commit. As duas pontes em `electron/shim/` são a única exceção à proibição de `.dll`.

## O que já foi testado de verdade

| Jogos | Situação |
|---|---|
| Yellow, Crystal, Emerald, FireRed, Black, SoulSilver, Platinum, Ultra Sun, Ultra Moon | Abrem, com menu de pausa conferido |
| Legends: Z-A 2.0.1 com DLC | Abre, com menu, configurações, reinício, save e quadros extras conferidos. Falta uma partida longa |
| X, Y, Omega Ruby, Alpha Sapphire e os demais de GB a DS | Sem ROM para testar |
| Scarlet, Violet, Let's Go, Arceus, Sword, Shield | Nunca abertos com cópia real: ponte, opções e quadros extras conferidos só pelo código dos programas. O preparo do Scarlet parou no meio em 25/12/2026 e continua ao abrir o jogo |

Segundo os autores dos programas, Shield nunca foi testado, ninguém terminou Sword e o PL:A Recomp para Windows só foi testado no Wine.

## O que falta

1. Switch: montar e abrir o Scarlet, depois os outros seis, conferindo menu e configurações.
2. Testar o menu de pausa com o controle físico, principalmente o X como START no Emerald e no FireRed.
3. Testar em batalha as trapaças ainda sem teste, e as da 2ª geração.
4. Barra de progresso na abertura dos jogos de Switch, para quem só tem HD (proposta, sem aprovação do autor).
5. Com o card na tela, não há atalho para trocar o save (só em Configurações → Meus jogos).
6. A linha do tempo tem anos repetidos (dois "2004").
7. Ficha completa do Pokémon no Bank: quatro prévias em `Ideias de Menus/Bank/`, à espera da escolha do autor.
8. Revisar datas, sinopses e créditos do catálogo (marcados como não verificados).

**Pedidos do `Ideia.txt` ainda abertos**

| Pedido | Situação |
|---|---|
| Fundo para cada jogo | Parcial: um por região |
| Mapa da região e mapa-múndi | Mapa-múndi feito em 26/12/2026 (aba Mapa), com a equipe de todos os saves passeando, como no Poké Pelago: os de água nadam e os que voam passam por cima do mar (`MapWalkers.tsx`; caminhos em `homes` e `stroll`, de `world.ts`). Mapa próprio de cada região, com cidades e rotas: não feito |
| Ordenar por região e cronologia | Só por lançamento (região foi removida em 14/10) |
| Box art, letterbox | Adiados pelo autor em 24/12/2026 |
| Pasta de keys/BIOS nas Configurações | Não feito (o campo sem efeito foi retirado) |
| Todos os saves em `saves/` | Falta Sun e Moon (Azahar) |
| Visual de coletânea (`Ideias de Menus/`) | Prévias de ano em destaque, Pokémon ao lado do treinador no Start e dica do menu no carregamento vistas em 25/12/2026: o autor preferiu as telas como estão, por ora |
