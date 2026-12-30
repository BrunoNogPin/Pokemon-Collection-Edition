# Pokémon Collection Launcher — Planejamento

> Fonte da verdade do projeto: como ele funciona hoje e o que falta. Atualizado em 27/12/2026.
> Guia de quem joga: [`README.md`](README.md) (sem assunto de código). Comandos e pastas do código: [`DESENVOLVIMENTO.md`](DESENVOLVIMENTO.md). Requisitos originais do autor: [`Ideia.txt`](Ideia.txt) (preservar). O que mudou em cada versão: [`CHANGELOG.md`](CHANGELOG.md) (toda alteração entra em "Em andamento" no mesmo commit).
> Relatos antigos ficam no histórico do Git, não aqui.

## Como rodar

- `iniciar.bat`: abre o aplicativo. Só monta de novo quando algo mudou (`scripts/build-needed.mjs`), e a janela preta se fecha sozinha. Precisa de Node.js.
- `npm test` · `npm run test:e2e` · `npm run test:desktop` · um jogo de verdade: `node scripts/testa-jogo.mjs <jogo> <pasta de trabalho>`
- ROMs: pasta `Roms/` (reconhecidas pelo cabeçalho) ou em outras pastas somadas no Menu (F1; `paths.romsDirs`). O launcher chama de Menu o que o menu de pausa chama de Configurações.

- **Executável:** `npm run package` monta `release/Pokemon Collection Launcher/` (com o `.exe`) e o `.zip` para um release. Com o launcher aberto, sai só o `.zip`. Só entram arquivos do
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
| `electron/forks.cjs`, `forks/`, `scripts/fork.mjs` | Programas adaptados por nós: quando abrem, as nossas mudanças e a compilação |
| `electron/sharp-textures.cjs` | "Menus e letras nítidos" dos jogos de 3DS |
| `electron/n3ds.cjs`, `recomp.cjs`, `nup.cjs`, `fast-cache.cjs` | Jogos de 3DS e de Switch |
| `electron/generator.cjs`, `gerador/` | Acelerador do preparo dos jogos de Switch |
| `electron/player.cjs`, `src/player/` | Jogos de GB e GBC, e o menu de pausa |
| `electron/trainers.cjs`, `savetool/` (C#) | Leitura e alteração dos saves |
| `src/` | Interface React. Catálogo em `src/data/catalog.json`, textos em `src/domain/i18n*.ts` |
| `src/domain/world.ts`, `places.ts`, `worldLand.ts`, `placeLabels.ts`, `habitat.ts`, `i18nMap.ts` | Aba Mapa: regiões, cidades e lugares (com textos), contornos tirados da pintura, posição dos nomes e onde cada Pokémon anda (terra, água ou ar). As sombras das regiões não visitadas saem de `node scripts/build-map-shades.mjs` |
| `src/domain/audio.ts`, `scripts/compose-music.py` | Músicas do launcher: uma por tela, compostas em código (`python scripts/compose-music.py` refaz os arquivos de `Assets/_standard/musicas/`) |
| `Assets/_standard/` | Artes originais: ver [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md) |

`src/data/catalog.json` é gerado de `Pokemon_Main_Core_Games.md` por `npm run catalog:generate`: mude o texto lá, não no JSON.

## Como os jogos abrem

| Jogos | Motor | Save em `saves/` |
|---|---|---|
| Gerações 1 e 2 | mGBA dentro do launcher (`@thenick775/mgba-wasm` 2.7.1) | Sim (`<nome-da-rom>.sav`) |
| Gerações 1 e 2 em tela larga (opcional) | Nosso FullDex (`forks/README.md`) | Sim, copiado na abertura e no fechamento |
| Ruby, Sapphire, Emerald, FireRed, LeafGreen | FullDex v1.9.3 (`--rom`, widescreen) | Sim |
| Diamond, Pearl, Platinum, HG, SS, Black, White, B2, W2 | FullDex (tela widescreen) | Sim |
| X, Y, Omega Ruby, Alpha Sapphire, Ultra Sun, Ultra Moon | FullDex (parte de 3DS) | Sim, copiado na abertura e no fechamento |
| Sun, Moon | FullDex: o launcher monta o jogo com a ferramenta que vem com ele (`buildSteps` em `electron/n3ds.cjs`) | Sim, copiado também a cada gravação |
| Scarlet, Violet | PokeV-Recomp v0.26.0 | Sim, copiado na abertura e no fechamento |
| Legends: Z-A | ZA Recomp v0.1.33 | Sim, copiado na abertura e no fechamento |
| Let's Go, Pikachu!/Eevee! | AnotherLetsGoRecomp v0.8.0 | Sim, copiado na abertura e no fechamento |
| Legends: Arceus | PL:A Recomp v1.5.0 | Sim, copiado na abertura e no fechamento |
| Sword, Shield | SwSh Recomp v0.3.3 | Sim, copiado na abertura e no fechamento |
| Brilliant Diamond | uDPRE (convertido) | Sim, trocado ao abrir e ao fechar |
| Shining Pearl | o emulador que a pessoa escolher | Não: o Bank mexe na cópia importada |

- **Emulador próprio** no Menu continua valendo para qualquer jogo; nesse caso não há menu do launcher nem Quick Resume.
- **Importar um save:** "Usar um save que já tenho" abaixo de Jogar, ou Menu → Meus jogos → jogo. Aceita `.dsv` do DeSmuME, confere se é do
  jogo certo e guarda o anterior em `saves/backups/launcher/`.

### Uma janela só

O launcher fica na tela de carregamento até o jogo ter imagem, some, e volta antes de o jogo fechar. A janela do jogo nasce escondida e usa o nome, o
ícone e o lugar do launcher na barra de tarefas. Emuladores escolhidos à mão não têm ponte: neles o launcher se minimiza após 3 segundos.
Com um jogo aberto, o launcher não reage a teclado, controle nem mouse.

**Tela cheia** é uma só: a do launcher e a dos jogos andam juntas, e F11 alterna nos dois. Com o menu de pausa aberto, Alt+Tab esconde o menu junto com o jogo.

### GB e GBC (no próprio launcher)

- O estado fica em `saves/<rom>.state`; carregar um estado não troca o `.sav`. O save da sessão anterior fica em `saves/backups/*.anterior.sav`.
- **Pokédex e trapaças** (`src/player/memory.ts`, `cheats.ts`): lidas e escritas na memória do jogo, com endereços do projeto pret. Andar pelas paredes
  para nas bordas do mapa (sair dele travava o jogo).

### GB e GBC em tela larga (nosso FullDex)

- Opção "Game Boy em tela larga", em Menu → Tela e controle, ligada de fábrica (`gameBoyMode`). Só aparece se `Pokemon Fulldex Launcher.exe` estiver ao lado do FullDex original.
- Vale para as cópias americanas/europeias de Red, Blue, Yellow, Gold, Silver e Crystal, reconhecidas pelo SHA-1 (`electron/forks.cjs`). As outras abrem como sempre.
- O mapa mostra 48 colunas a mais de cada lado. Em batalhas, menus e abertura, o fundo da tela continua para os lados (`gba/frontend/sides.h`, opção `fill_sides`).
- O FullDex só aceita um save com o nome dele: o da pessoa é copiado para `gb-saves/` na abertura e volta no fechamento (`syncSave`).
- O ponto de "Continuar" e o estado salvo passam de um modo para o outro (`electron/gb-points.cjs`): vale o mais novo. Os dois emuladores são mGBA, mas o nosso FullDex só lê o estado puro e o modo normal só o lê dentro de um PNG (puro, ele trava). A tela larga roda sempre como Game Boy Color; o modo normal, Red e Blue como Super Game Boy. A moldura dele vem do ponto anterior do modo normal; sem um, ela fica branca até reiniciar o jogo.
- Pausa, equipe, mochila, mapa e trapaças funcionam.

### GBA e DS (FullDex)

- `electron/fulldex-config.cjs` grava `saves/ssrecomp.cfg` antes de abrir: desliga avisos e os HUDs de equipe e mapa (cobrem os nomes na batalha).
- **Widescreen e segunda tela no DS:** precisa de `--funcs data/funcs/<código>.txt` e `--jit` (`launch.cjs`); HeartGold e SoulSilver têm a tabela embutida.
  Para a tela de toque, o analógico direito move um cursor e o gatilho esquerdo toca.
- **Widescreen no GBA** vale no mapa; na abertura, nas caixas e em outras telas, o nosso FullDex continua o fundo para os lados (`fill_sides`, a mesma opção do Game Boy); no original, são faixas pretas.
- **Pontos que o FullDex não guarda no GBA:** ele toma um ponto retomado numa tela estreita por "sem widescreen" e deixa de guardar o Quick Resume até
  fechar. Avisa em `game.log` ("not kept as the automatic state"); `overlay.cjs` lê isso (`watchPoint`) e, ao fechar, salva pela vaga manual, devolve a
  vaga como estava e grava o ponto como automático (`keepPoint`, `writeAutomatic`). Na abertura não há progresso: o jogo recomeça.
- Mudar o formato da imagem no GBA pode reabrir no último save: o estado só serve na mesma largura. O menu avisa.

- **Pokémon seguidor no GBA** usa as figuras da ROM de HeartGold ou SoulSilver, que o FullDex só procura na pasta dele: `lendFollowers` deixa lá um atalho.
  Precisa do widescreen ligado, e o Pokémon aparece a partir do primeiro passo. O FullDex o desenha sempre por baixo de tudo; a ponte
  (`shim/follower.h`) o traz para a frente de quem está mais acima na tela. Conferido no Emerald e no FireRed.
- **Menu de batalha no DS:** o padrão é `strip`, com os botões do próprio jogo (escolha do autor em 26/12/2026). `shim/battle.h` troca, na memória do
  programa, as cores do estilo colorido e o recorte da fila de Poké Bolas do Black/White, que cortava a sexta. São endereços achados pelo conteúdo: se
  o FullDex mudar, nada é trocado.

### 3DS (FullDex)

- `n3ds.cjs` cria `engines/fulldex/pokemon-ds-wide/3ds/<título>/` e monta o código **uma vez** (10 a 15 minutos, cerca de 1,2 GB).
- **Menus e letras nítidos** (`sharp-textures.cjs`): o programa grava as imagens do jogo em `data/launcher-hd/originais` e lê as nossas de `data/launcher-hd/pacote`.
  Elas são refeitas depois que o jogo fecha, as folhas de letras primeiro e depois das menores para as maiores, em até 4 núcleos (nunca mais que a metade), até 1 GB por jogo. Letras e imagens grandes: ampliar e apertar as bordas.
  Desenhos: seguir os contornos, alisar e devolver as cores originais; onde um detalhe se perde (olhos, "Lv."), vale o caminho das letras. Acima de 512 de lado, só o dobro: com 4 vezes, o Ultra Moon caía a 50% da velocidade ao abrir
  a equipe; assim fica em 100% (medido em 1920x1080). Não liga se a pessoa já tem um pacote em `data/hd-textures`.
- **Controles do 3DS:** o launcher deixa o programa sempre no estilo Nintendo, e a ponte troca teclas e botões antes de ele os ver (`LAUNCHER_KEYS` e `LAUNCHER_PADS`,
  montados por `engine-controls.cjs` com o que a pessoa escolheu, em `data/launcher-controles.cfg`). O padrão é o dos outros consoles: X = A, Z = B, S = X e A = Y.
- **Contorno na batalha (Ultra):** o programa só conhecia os desenhos de contorno do mundo. `dropBattleOutline` acrescenta o da batalha (`a9ec3967b2e970f1`) em `titles/<título>/profile.toml`.
- **Telas de Ultra Sun e Ultra Moon:** batalha, menu do X, mochila e tela de salvar são arrumados pelo `usumfix`, uma DLL de código aberto do FullDex. A nossa versão dela
  (`SDL2_fulldex_launcher.dll`, feita por `scripts/fork.mjs`) entra na pasta do jogo a cada abertura (`installScreens`); sem ela, fica a original.
- Em Ultra Sun e Ultra Moon o Direcional chama a
  Poké Montaria; sem controle, o launcher o faz andar (`applyLaunch`), a não ser que a pessoa tenha escolhido.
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
| Brilliant Diamond | `u2-bot/uDPRE` (convertido, não recompilado) | 1.3.0 |

- **Cópia aceita:** `.nup`, ou a pasta extraída (`exefs` e `romfs`, com a atualização aplicada) dentro de `Roms/`. As duas já estão abertas, sem chaves.
  `.xci` e `.nsp` são cifrados: o launcher pede outra cópia ou usa o emulador escolhido. Cópia de outro jogo ou versão é recusada na hora.
- **`.nup` em Let's Go, Arceus, Sword e Shield:** os programas só leem a pasta, então `nup.cjs` abre o arquivo antes, em
  `engines/recomp-data/<jogo>/origem/`, apagada no fim. Cada arquivo é conferido pelo SHA-256. Só em Sword e Shield a DLC vai para `extracted/aoc/<ID>/`.
- **Z-A 2.0.1:** o ZA Recomp não a lista, mas os endereços que ele usa têm o mesmo código da 2.0.2. O launcher troca, só na cópia de trabalho, os 8
  primeiros bytes do ID de compilação (`SAME_ADDRESSES`, em `roms.cjs`). O `.nup` não é alterado.
- **Preparo acelerado (`generator.cjs`, `gerador/`):** o tradutor dos motores (`lasgen`) usa um núcleo só. O nosso roda dentro dele e divide o trabalho:
  no Scarlet, de 5min49 para cerca de 1min30. As funções gigantes saem primeiro, e as duas que levavam 9 e 16 minutos no compilador dispensam o
  otimizador (menos de 1% do tempo de jogo cada). `LAUNCHER_RAM_MB`, lido pela ponte, deixa o motor abrir 13 compiladores em vez de 6 num PC de 16 GB.
  Se algo sair do esperado, roda o `lasgen` original. Recompilar: `node scripts/build-shim.mjs`.
- **Fim do preparo:** `startFast` põe a pasta de peças no SSD antes de começar (juntá-las num HD levava 4 minutos; no SSD, segundos), e `drawIcons` desenha
  os ícones dos botões de Scarlet e Violet enquanto o código compila (eram 3 minutos no fim, com o processador parado).
- **Preparo único:** 10 a 40 minutos e de 6 a 18 GB por jogo, em `engines/recomp-data/<jogo>/` (até o dobro durante o preparo quando o `.nup` é aberto
  antes). Refeito se a cópia ou o motor mudar. Sword e Shield não têm preparo por comando: a janela do programa fica oculta (`LARECOMP_SETUP_DIR`).
- **Save:** vale o mais novo entre `saves/<jogo>.sav` e o da pasta do jogo; o outro vai para `saves/backups/launcher/`.
- **Cache no SSD:** ao abrir, esses jogos leem milhares de arquivos pequenos (`cache/`, 1,3 GB no Z-A). Com o launcher num HD e o Windows num SSD,
  `fast-cache.cjs` passa a pasta para `%APPDATA%/pokemon-collection-launcher/cache-switch/<jogo>` quando o jogo fecha e deixa um atalho no lugar.
  Precisam sobrar 10 GB no SSD. No Z-A, a preparação caiu de 133 para 11 segundos.
- **Programas que se reabrem:** Let's Go, Arceus e Sword/Shield às vezes acham ocupado o endereço de memória de que precisam. `LARECOMP_REEXEC=20` impede
  o processo solto, e o launcher tenta de novo. No Arceus, a "Tela de título" também reabre o programa: o launcher espera o último fechar.
- **Abertura do Z-A:** ele prepara 4.271 efeitos de vídeo a cada vez e, com menos de 24 GB de memória, joga tudo fora: só serve para encher o cache em
  disco. Com o cache já feito por este motor e nesta placa (`shaders`, em `recomp.cjs`; marca em `cache/launcher-shaders.txt`), a etapa é pulada. Com o
  computador recém-ligado, de 29 para 14 segundos; de novo em seguida, de 5 para 3.
- **Z-A a 60 fps:** num PC intermediário o motor escolhe 30, de quando o jogo ficava em câmera lenta abaixo de 60. Hoje a velocidade não depende dos
  quadros (59,6 de 60 passos por segundo, medidos). O launcher troca essa escolha uma única vez (`smoother`). Andando pela cidade: 56 em média, com quedas
  a 41. A resolução dinâmica não muda nada ali: o limite é o processador. Let's Go, Sword, Shield e Arceus começam em 30, porque nos próprios programas
  o modo de 60 é experimental; dá para trocar no menu.
- **Andar aos trancos no Let's Go:** o jogo só corre com o direcional a 98,9% do curso, e a 60 fps qualquer tremor do dedo alternava correr e andar, com uma
  freada a cada troca. A ponte (`LAUNCHER_RUN_EDGE`) faz valer como fim de curso a partir de 80%, e só volta a andar abaixo de 70%.
- **Quadros extras:** o Let's Go tem gerador próprio; nos outros quem gera é a ponte (`shim/framegen.h` e `framegen.comp`), entre cada dois quadros prontos. Só
  liga quando a tela mostra o dobro dos quadros do jogo. O contador do motor conta só os quadros do jogo; `frame_fps=1` mostra os dois. Fica em `launcher.ini`, ao lado do `larecomp.ini`. Custa meio quadro de atraso nos botões, e em
  giros rápidos de câmera as letras fixas da tela tremem de leve. No 3DS, a opção é do FullDex (30 para 60 quadros).
- **Diagnóstico:** `engines/recomp-data/<jogo>/logs/launcher.log`. O ZA Recomp não dá suporte a launchers de terceiros: antes de relatar um erro lá,
  repetir abrindo o `lasrecomp.exe` direto.
- **Avaliados e deixados de fora:** `raulzrrs/letsgo-recomp`, `voerasdotcom/swsh-recomp`, `itskimo/LodeStar-Recomp`, `gabrielsem16-bot/PokeZ-ARecomp`
  (cópia parada) e Tera Recomp (exige chaves e firmware).
- **Brilliant Diamond (integrado em 27/12/2026; aberto com uma cópia do save do autor, chegou ao mapa em Canalave City):** `u2-bot/uDPRE` (MIT, 0.5.15), programa pronto feito em Unity, que só converte os
  arquivos da cópia 1.3.0 (cerca de 7 GB; 15 minutos no HD do autor). Código em `electron/converted.cjs`; em `recomp.cjs`, `converted: true`.
  - Abre o `Dpr.exe` direto, e não o `uDPRE.exe`: é este que se atualiza sozinho pela internet. O jogo pronto e a marca de preparo ficam na pasta do motor.
  - **Save:** o programa só grava em `%USERPROFILE%/AppData/LocalLow/DefaultCompany/Dpr/nn/save/…`, sem opção de trocar. O launcher copia de e para
    `saves/brilliant-diamond.sav`; vale o mais novo, e o substituído vai para `saves/backups/launcher`. Por isso `testa-jogo.mjs` se recusa a abri-lo.
  - **Menu de pausa:** a ponte é a `version.dll` (`electron/shim/unity.c`), que o Unity carrega sozinho; ela ignora o `UnityCrashHandler`, que tomava o canal do
    launcher. O estilo do controle e os ajustes vão para o `pc_settings.ini` (`applyPadLayout`; opções `SINNOH`, em `recomp-options.cjs`).
  - **Imagem:** `launcher.ini`, ao lado do `pc_settings.ini`, traz `screen_scale`, `shadow_resolution` e `texture_detail`, que a ponte aplica pelas funções do Unity (`read_picture`). Testados sem efeito visível neste jogo, e por isso
    fora do menu: suavização de bordas, filtro de texturas ao longe, distância do cenário, resolução acima da tela e os `bloom*` do programa. O Unity guarda a última resolução no registro: a ponte sempre pede a da tela.
  - **Rede:** o uDPRE abre a partida para a rede da casa e mostra um chat, que o Enter ativa. O launcher abre com `lan=0` e `world=0`, se a pessoa não tiver escolhido (`withoutNetwork`).
  - **Conferido em 27/12/2026, pelo launcher e com cópias:** abertura, menu de pausa, mochila, caixas, Pokédex, F11, volta ao jogo, fechamento e gravação dentro do jogo, que volta para `saves/`.
  - **Falta:** tradução de fã em PT-BR (`Igorhls/uDPR-tradu-o`, feita para o uDPR).
  - Relato aberto no projeto: o jogo congela na Rota 207 depois de vencer um treinador.
  - Plano B: `Veemyu/strahlender-xnu`, com quedas relatadas em batalhas, trocas de cena e Grand Underground.
  - **Shining Pearl:** o uDPRE 0.5.15 e o strahlender-xnu só aceitam o Brilliant Diamond 1.3.0. Está tudo preparado (reconhecimento, save, mochila, Pokédex e tema): quando um
    deles aceitar, basta reativar a linha comentada em `GAMES`, de `recomp.cjs`, com uma pasta de motor só para ele. Até lá, abre no emulador que a pessoa escolher.

## Menu de pausa único

O mesmo menu (`src/player/PauseMenu.tsx`) em todos os jogos. Abre com Start ou Esc. O jogo parado aparece no meio; à esquerda fica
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
- **Equipe, área, mochila e caixas** (`TeamSide.tsx`, `BagAndBoxes.tsx`, `savetool/Companion.cs`): lê a memória do jogo ou, no 3DS e no Switch, o último save.
- **Cheats desligados de início** (`cheats` em `settings.ts`: todos, ou por jogo). Sem permissão, os que estavam ativos ficam guardados em
  `saves/launcher-cheats.json` e voltam quando ela volta (`cheats.cjs`).
- **Itens na mochila** (`savetool/Items.cs`): o save é alterado pelo PKHeX, e só os trechos que mudaram vão para a memória do jogo (ordem `patch` da ponte
  no GBA e no DS; direto na memória no GB). A pessoa escolhe a quantidade e pode incluir o que ainda não tem. No 3DS e no Switch o jogo fecha, o save é alterado e ele reabre nele. Itens-chave ficam de fora.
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
- **Editor de Pokémon** (opção G, escolhida pelo autor em 27/12/2026; só com cheats): `src/components/MonEditor.tsx`, na ficha do meio do Bank. A tela não conhece as
  regras: pede ao `savetool/Editor.cs` (`edit`, `choices`, `keep`) e recebe um rascunho, os campos que o jogo tem e o que ele estranharia. Só `keep` grava, com as mesmas
  conferências de uma troca. Pokémon novo: nasce de um encontro real do jogo (selvagem ou presente antes de ovo, reide, troca e evento), que é refeito quando a escolha não
  cabe nele. "Acertar" faz o mesmo num Pokémon que já existia, mantendo o dono. Textos em `i18nEditor.ts`. Limite: algumas espécies que só chegam ao jogo por transferência ficam com o aviso.
- **Pokédex:** soma os saves e as caixas, e abre também a de cada jogo na ordem regional (`regionalDex.json`, dados da PokeAPI, BSD-3).
- **Campeão:** card dourado com a equipe do Hall da Fama. Black/White mostram "História concluída". Sun a Ultra Moon só guardam as espécies: o nível é o de hoje,
  e a tela avisa. No Switch nenhum guarda a equipe: Sword, Shield, Brilliant Diamond, Shining Pearl, Scarlet e Violet mostram quem tem a fita de Campeão;
  Let's Go, só a vitória. Legends: Arceus e Z-A não têm Liga: "História concluída", pelo que só abre depois dos créditos (as Forças da Natureza e a
  Royale infinita), então quem acabou de terminar pode ainda não ver o selo.
- **Caixa do Let's Go:** uma só, corrida, como no jogo (`Reader.Boxes` junta as 40 de 25; `Mover.Split` e `Join` desfazem a conta). LB/RB pulam 5 linhas.
- **Let's Go:** a equipe são casas das caixas, e o Bank recusa mexer nela (`PARTY_SHARED`). **Insígnias** no Switch: só Sword e Shield.
- Ícones dos Pokémon: os 1025, comuns e brilhantes, no estilo do Pokémon HOME e do Scarlet/Violet, em `Assets/_standard/icones-home` (decisão do autor em 26/12/2026; antes eram pixel art). Mais 350 formas (regionais, Unown, Vivillon, Rotom, bonés do Pikachu, megas…), listadas em `src/domain/formIcons.json`: o leitor de saves informa a forma (`Reader.Form`) e `iconName` escolhe o arquivo; sem desenho, vale o da espécie. Faltam na fonte: tipos do Silvally, padrões de Scatterbug e Spewpa, versão rara de Sinistea e Polteageist, Dudunsparce de três segmentos. A Pokédex mostra só a forma comum. Itens seguem em pixel art: `pokesprite-images` (MIT) e, o que ele não tem, `Assets/_standard/icones-itens`, por `scripts/pixel-icons.mjs`. Item sem figura mostra um saquinho. As frutas Hyper da DLC do Legends: Z-A têm mesmo as cores opostas às das comuns (a Hyper Sitrus é azul): não "corrigir".

- **Fichas da Pokédex:** `electron/guide.cjs` guarda as de cada jogo com save (na memória e em `%APPDATA%/pokemon-collection-launcher/pokedex`), refeitas só
  quando o leitor de saves muda. Categorias e descrições em `src/data/dex/` (`scripts/build-dex-texts.mjs`, dados da PokeAPI); as 715 categorias em português
  e as 9.340 descrições em português foram traduzidas aqui (`pt.json`), porque os jogos não têm versão em português: as descrições, em 27/12/2026, por um tradutor automático
  rodando só neste computador, sem revisão uma a uma. Fraquezas em `src/domain/typeChart.ts`.
- **Controles do Bank:** teclas em `BANK_KEYS` e analógico direito em `BankStick` (`src/domain/input.ts`). Na caixa corrida do Let's Go, para cima e para baixo rola.

## Visual e som

- **Estilo de cada jogo:** 13 desenhos em `src/skins.css`, um por família (`skinOf`, em `theme.ts`), feitos só com CSS, sem imagens dos jogos. Quem envolve a tela
  usa `{...themed(jogo)}`. O tema se escolhe em Menu → Tela e controle (`look`: dinâmico, clássico ou o de uma geração). Letra de pixel: Jersey 15 (OFL), só em GB, GBC e GBA.
- **Claro e escuro:** `tone`, ao lado do tema. Cada desenho tem os dois modos no fim de `src/skins.css`: regras `[data-tone="dark"]` nos que nasceram claros e `[data-tone="light"]` nos que nasceram escuros. O Clássico escuro é o visual antigo; o claro usa `data-skin="classic"`.
- **Cores por jogo** em `src/domain/theme.ts` (um teste confere se os textos são legíveis). **Peças comuns** em `src/ui.css`, `ui.tsx`, `MenuView.tsx`, `MonCard.tsx`.
- **Tamanhos** em `rem`, que acompanha a tela vezes o tamanho escolhido (60% a 160%; o 100% de hoje é o antigo 80%). `src/domain/fit.ts` marca as janelas apertadas.
- **Analógico direito** (`src/domain/scroll.ts`): rola a lista ganhando velocidade, e a seleção vai junto, na mesma altura da tela. Lista nova: `useList`.
- **Som ao navegar** sintetizado em `src/domain/audio.ts`. A música toca só na seleção de jogos, com arquivos da pessoa em `music/`.
- O idioma do launcher não muda o do jogo (vem da ROM). O japonês não foi revisado por falante nativo.

## Como trabalhamos (combinado com o autor em 30/12/2026)

1. Uma frente por vez, até o fim, cada uma na própria conversa. Ideia nova entra na fila abaixo; o autor decide a ordem.
2. Tudo que for visual começa por prévia. Aprovada, vale para o conjunto inteiro, sem parar na primeira parte.
3. Antes de entregar, um teste abre os jogos afetados, fotografa cada menu e mede a velocidade; o autor recebe a folha com as fotos.
4. Ao autor cabe só o que depende dele (gosto, sensação do controle, diversão), em até 5 itens.
5. Agentes só em trabalho grande, que o autor ainda não tem como ver (jogo novo, menus refeitos): rodam sem perguntar, durante o trabalho, e os ajustes são feitos antes da entrega. Em ajuste pequeno pedido por ele, não: ele mesmo valida depois.

**Fila:** 1) agentes sobre o trabalho de 29/12; 2) montar o teste com fotos do item 3; 3) abertura e seleção de save nas duas telas. **Guardado para quando o autor chamar:** remaster dos jogos de 3DS (abaixo), que toma o lugar da mochila, das opções e do menu do X no desenho novo.

**Rumo do visual dos jogos de 3DS, em conversa (30/12/2026):** o autor gostou do trabalho da batalha desenhada por nós, mas achou que saiu da ideia original. Quer as peças originais do jogo, sem o aspecto pixelado, com cara de remaster e sem inventar. Vale para o 3DS; os outros consoles estão bons. Ele viu o teste abaixo, gostou bastante e pediu para guardar para depois. Ao retomar, começar pela prévia da batalha, da mochila, das opções e do menu do X com as peças originais refeitas, já medindo a velocidade. Proposta ainda sem resposta dele: peças arrumadas para uma tela só, e não a telinha inteira do 3DS num canto; o desenho nosso da batalha continua como opção.
Teste feito: 501 imagens do Ultra Moon refeitas por IA no computador (`tools/realesrgan`, modelo `realesrgan-x4plus-anime`, 37 s), com as cores originais devolvidas e usadas como pacote de texturas: botões, ícones, selos e cenário da batalha ficam limpos. Defeitos vistos: letras miúdas dos selos (NORMAL), Poké Bola de desmaiado, mato com menos detalhe; nomes e números da batalha continuam pixelados (folhas de letras não entraram); com "Com as peças do jogo", os comandos não foram reconhecidos no teste. Velocidade não medida. O autor gostou muito do resultado. Filtro antes da IA (`previas/remaster/filtros.png`): nos desenhos, quase não muda, e direto da original sai um pouco mais nítido; nas letras miúdas, dobrar antes com bilinear ou bicubic sai melhor, e nearest é o pior. Roteiro em `forks/codigo/teste-3ds/rem/faz.py`, folha em `forks/codigo/previas/remaster/antes-e-depois.png`.

**A conferir na batalha nova (Ultra Sun e Ultra Moon), junto com o item 1 da fila:**
- As setas só foram testadas no teclado: falta o controle (direcional, analógico, L + A e desligar o controle no meio do jogo).
- Só Ultra Moon foi aberto, contra Pokémon selvagem. Faltam Ultra Sun, batalha em dupla e o botão grande de Z e Mega de verdade.
- `testa-jogo.mjs ultra-moon`: "estado salvo, com aviso" falhou em uma de três vezes, sem causa conhecida.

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

**Página do projeto:** `pagina/index.html`, com as fotos em `pagina/img/` (cópias das de `docs/`). A conta gratuita não libera o GitHub Pages em repositório privado:
o autor decidiu em 28/12/2026 deixá-la só no privado, sem repositório público. Para ir ao ar um dia, seria preciso a conta Pro, e a página ficaria aberta a todos.

**GitHub:** `BrunoNogPin/Pokemon-Collection-Edition` (privado, branch `main`). O script recusa repositório público, arquivo proibido em qualquer commit novo,
arquivo acima de 50 MB e alteração sem commit. As duas pontes em `electron/shim/` e o `gerador.exe` são a única exceção à proibição de programas prontos.

## O que já foi testado de verdade

| Jogos | Situação |
|---|---|
| Yellow, Crystal, Emerald, FireRed, Black, SoulSilver, Platinum, Ultra Sun, Ultra Moon | Abrem, com menu de pausa conferido |
| Legends: Z-A 2.0.1 com DLC | Abre, com menu, configurações, reinício, save e quadros extras conferidos. Falta uma partida longa |
| X, Y, Omega Ruby, Alpha Sapphire e os demais de GB a DS | Sem ROM para testar |
| Scarlet 4.0.0 | Preparado e aberto, com quadros extras e contador conferidos na tela de título (60 → 120 fps). O autor jogou |
| Legends: Arceus | Preparo inteiro sem erro, em 32 min com o PC ocupado (1.1.1). O código gerado equivale ao do tradutor original nos três módulos conferidos. Ainda não aberto |
| Let's Go, Eevee! | O autor jogou. Abertura, menu, caixa corrida, configurações, reinício e fechamento conferidos. Corrida sem trancos medida com um direcional simulado que treme; falta o autor confirmar no controle dele |
| Violet, Let's Go, Pikachu!, Sword, Shield | Nunca abertos com cópia real: ponte, opções e quadros extras conferidos só pelo código dos programas |

Segundo os autores dos programas, Shield nunca foi testado, ninguém terminou Sword e o PL:A Recomp para Windows só foi testado no Wine.

## Pauta de 28/12/2026 (pedida pelo autor em 27/12/2026)

1. **Discord: feito.** Cadastro único do autor, "Pokémon Collection Edition" (número público em `DISCORD_APP`, `src/domain/settings.ts`). Aparece ao abrir o programa, sem login. Conferido com um Discord de verdade.
   Falta, se o autor quiser: ícone do aplicativo no portal do Discord.
2. **Pokédex maior: feito** (opção B: coluna de 42rem, imagem de 24rem), com as 34 formas Gigantamax desenhadas no estilo dos ícones (`<número>-gmax.webp`).
3. **Músicas próprias: feito.** Cinco faixas compostas em código. Tocam no programa; o autor ainda precisa ouvir e aprovar.
4. **Cópias próprias (fork) dos programas que abrem os jogos.** Consulta ao GitHub em 27/12/2026:
   - Os de Switch (ZA, Scarlet/Violet, Let's Go, Sword/Shield) têm código aberto, licença MIT, e nasceram do mesmo projeto: o LAS Recomp, de peiikai. Uma melhoria na base pode servir a vários.
   - Exceção: o repositório do PL:A Recomp (Legends: Arceus) só tem o leia-me e o programa pronto. Sem achar o código, não dá para trabalhar nele.
   - O FullDex é GPL-3.0: dá para mudar, mas quem distribuir a versão mudada tem de oferecer o código dela.
   - uDPRE é MIT e quase todo em Python.
   - Custo: os projetos mudam toda semana, e cada cópia precisa receber as novidades dos autores. Recomendação: só copiar quando a ponte (`electron/shim/`) não resolver, começando por um, e oferecer a melhoria ao autor original.
   - No GitHub, o fork de um repositório público é público. Para trabalhar em particular, o caminho é uma cópia num repositório privado nosso.
   - Situação: retomado em 29/12/2026, na ramificação `forks`, pelo FullDex. Ver `forks/README.md`. O original continua instalado, e o nosso fica ao lado.
5. **Fotos do guia: feito**, com o mapa, a Pokédex e o Bank novos.
6. **Mapa: feito.** Pintura nova (`Assets/_standard/mapa/mundo.webp`, 4576 × 2574) a partir dos mapas oficiais. Anistar ficou a nordeste de Kalos, como no mapa do jogo.
   Mudou a pintura? Refazer o contorno em `worldLand.ts`, conferir `places.ts` e rodar `build-map-shades.mjs` e `npm run assets:sync`.

## Plano do fork (pedido do autor em 29/12/2026)

O alvo são melhorias gerais de jogabilidade, vídeo e gráficos; a tela larga foi só a primeira. O autor aprovou a lista inteira em 29/12/2026, com uma regra:
**cada melhoria é uma opção do menu de pausa**. Feito nos jogos de Game Boy em tela larga:

| Frente | Melhoria | Onde vale |
|---|---|---|
| Jogabilidade | Cheats, texto instantâneo, TM que não gasta, correr segurando B | Os seis jogos |
| Vídeo | Fundo no lugar das faixas em batalhas e menus (já vem ligado) | Os seis jogos e os de GBA |
| Vídeo | Câmera afastada | Os seis jogos |
| Gráficos | Jogo todo colorido, dia e noite | Red, Blue e Yellow (os de Johto já têm) |
| Gráficos | Pokémon seguindo o treinador, com a ROM de HeartGold ou SoulSilver | Todos menos Yellow, que já tem o Pikachu |

Feito em DS e 3DS (o diagnóstico está em `docs/ds-3ds.md`):

| Onde | Melhoria | Quem faz |
|---|---|---|
| DS | O fundo do menu continua no lugar das faixas pretas, com o desenho que se repete (quadriculado). O autor não quer listras, desfoque nem a marca de seleção vazando | Nosso FullDex |
| DS, menos HeartGold e SoulSilver | Pokétch ou C-Gear num canto ao andar | Nosso FullDex |
| DS | Câmera afastada e relógio do jogo | Launcher |
| 3DS | Menus e letras nítidos | Launcher |
| Ultra Sun e Ultra Moon | Desligar a batalha e o menu do X feitos para uma tela | Launcher |
| Ultra Sun e Ultra Moon | Tela de salvar por cima do jogo; menu do X sem caixas também em Ultra Moon | Nosso FullDex |

Exceção à regra da opção, decidida pelo autor em 29/12/2026: os lados dos menus de DS fazem parte da **tela larga** (`wide`) e não têm opção própria. Só ficam pretos no tamanho original: tela larga desligada ou formato 4:3.

Ficou para depois, do mesmo diagnóstico: letras e golpes maiores no DS (proposta 7) e os filtros de imagem no DS (proposta 8).

As cores do mapa são nossas (`forks/ferramentas/gb-cores.txt`). Em Red e Blue, as das batalhas são as que o próprio jogo mandava ao Super Game Boy; em Yellow, as dele.
No mesmo dia, o autor pediu também melhorias nos menus e no uso de uma tela só em DS e 3DS.

Nitidez HD, imagem suave, efeito de LCD e velocidade do avanço rápido já funcionam em tela larga, no menu de pausa.
Os jogos de DS abrem pelo nosso FullDex quando ele está instalado: as cores de batalha que a ponte trocava na memória (`shim/battle.h`) já estão no código dele.
Os de GBA também: a ponte acha a lista de figuras por busca (`shim/follower.h`), e a função que ela procura saiu igual na nossa compilação. O programa de 3DS não tem código aberto, mas as telas dos jogos de Alola passam por uma peça que tem (`usumfix`): nela dá para mudar menus.

Prévias de mochila, menu do X, batalha e opções do Ultra Moon foram aprovadas pelo autor em 29/12/2026 (`forks/codigo/previas/desenhadas-2`): peças e letras nossas (fonte Fredoka, licença livre OFL), só ícones, figuras e Pokémon do jogo, e a batalha um terço menor. **Feito: comandos e golpes da batalha**, em Ultra Sun e Ultra Moon, com a opção **Visual da batalha** (Novo, Com as peças do jogo, Original); detalhes em `forks/README.md`, item 8. **Mochila, opções e menu do X:** seriam no mesmo desenho, mas o autor prefere as peças originais em remaster (ver "Como trabalhamos") (os textos deles estão na memória do jogo, em UTF-16). Na batalha, ainda com as peças do jogo: escolha de alvo, golpes Z, detalhes do golpe e perguntas de sim ou não. O botão grande de Z e Mega fica à esquerda dos golpes, mas só foi visto com uma imagem de teste. Japonês, coreano e chinês usam a fonte do próprio jogo, lida da memória.

**Pedido do autor em 29/12/2026, para depois:** a tela de abertura e a de seleção de save devem mostrar as duas telas, parecido com o que Pokémon Black faz hoje. Entendido como sendo para os jogos de 3DS, começando por Ultra Sun e Ultra Moon; confirmar com o autor se vale para outros. Não começado.

## O que falta

1. Brilliant Diamond: conferir o controle físico e o preparo do zero a partir do `.nup`; Shining Pearl, quando houver um programa que o aceite.
2. Sun e Moon: jogar por mais tempo. O FullDex 1.9.3 não os anuncia (issue 285), mas abre os dois quando o launcher os monta; foram vistos abertura, cidade, menus, montarias e uma batalha.
3. Switch: abrir o Arceus, depois os outros, conferindo menu e configurações.
4. Testar o menu de pausa com o controle físico, principalmente o X como START no Emerald e no FireRed.
5. Testar em batalha as trapaças ainda sem teste, e as da 2ª geração.
6. Barra de progresso na abertura dos jogos de Switch, para quem só tem HD (proposta, sem aprovação do autor).
7. Com o card na tela, não há atalho para trocar o save (só em Menu → Meus jogos).
8. A linha do tempo tem anos repetidos (dois "2004").
9. Emerald: numa abertura com a Pokédex do próprio jogo na tela, o menu mostrou "Dados do último save" com a partida já aberta. Visto uma vez, sem confirmar.
10. Sugestões à espera do autor: o Bank abrir no jogo escolhido na biblioteca, e não no último usado; ordenar as caixas também por nível, tipo, brilhantes primeiro e jogo de origem.
11. Revisar datas, sinopses e créditos do catálogo (marcados como não verificados).

**Pedidos do `Ideia.txt` ainda abertos**

| Pedido | Situação |
|---|---|
| Fundo para cada jogo | Parcial: um por região |
| Mapa da região e mapa-múndi | Mapa-múndi feito em 26/12/2026 (aba Mapa), com a equipe de todos os saves passeando, como no Poké Pelago: os de água nadam e os que voam passam por cima do mar (`MapWalkers.tsx`; caminhos em `homes` e `stroll`, de `world.ts`). Em 28/12/2026, pintura nova e cidades navegáveis em cada região |
| Ordenar por região e cronologia | Só por lançamento (região foi removida em 14/10) |
| Box art, letterbox | Adiados pelo autor em 24/12/2026 |
| Pasta de keys/BIOS nas Configurações | Não feito (o campo sem efeito foi retirado) |
| Todos os saves em `saves/` | Feito, menos Shining Pearl |
| Visual de coletânea (`Ideias de Menus/`) | Prévias de ano em destaque, Pokémon ao lado do treinador no Start e dica do menu no carregamento vistas em 25/12/2026: o autor preferiu as telas como estão, por ora. A abertura e o Start foram refeitos em 27/12/2026 (prévia E2) |
