# Pokémon Collection Launcher — Planejamento

> Fonte da verdade do projeto. Atualizado em 25/12/2026.
> Registros anteriores: [`docs/HISTORICO.md`](docs/HISTORICO.md) (os trechos sobre `runner.ts` e `NativePortEntry` não valem mais).
> Requisitos originais do autor: [`Ideia.txt`](Ideia.txt) (preservar).

## Como rodar

- `iniciar.bat` (ou `npm start`): compila e abre o aplicativo de desktop. Precisa de Node.js. A janela preta do `iniciar.bat` se fecha sozinha.
- `npm test` · `npm run test:e2e` · `npm run test:desktop`
- ROMs: pasta `Roms/` (reconhecidas pelo cabeçalho) ou escolhidas em Configurações (F1).

## Como os jogos abrem

| Jogos | Motor | Save em `saves/` |
|---|---|---|
| Diamond, Pearl, Platinum, HG, SS, Black, White, B2, W2 | FullDex v1.9.3 (core melonDS embutido, tela widescreen) | Sim |
| Ruby, Sapphire, Emerald, FireRed, LeafGreen | FullDex (`--rom`, widescreen) | Sim (`emerald.sav`, via `saves_folder`) |
| Gerações 1 e 2 | mGBA dentro do launcher (`@thenick775/mgba-wasm` 2.7.1) | Sim (`<nome-da-rom>.sav`) |
| X, Y, Omega Ruby, Alpha Sapphire, Ultra Sun, Ultra Moon | FullDex (parte de 3DS) | Sim, copiado na abertura e no fechamento |
| Sun, Moon | Azahar 2127.1.1 (o FullDex não os suporta) | Não: o Azahar usa a pasta dele |
| Scarlet, Violet | PokeV-Recomp v0.26.0 (recompilado para PC) | Sim, copiado na abertura e no fechamento |
| Legends: Z-A | ZA Recomp v0.1.33 (recompilado para PC) | Sim, copiado na abertura e no fechamento |
| Let's Go, Pikachu!/Eevee! | AnotherLetsGoRecomp v0.8.0 (recompilado para PC) | Sim, copiado na abertura e no fechamento |
| Legends: Arceus | PL:A Recomp v1.5.0 (recompilado para PC) | Sim, copiado na abertura e no fechamento |
| Sword, Shield | SwSh Recomp v0.3.3 (recompilado para PC) | Sim, copiado na abertura e no fechamento |
| Brilliant Diamond, Shining Pearl | o emulador que a pessoa escolher (o launcher não traz nem baixa) | arquivo escolhido à mão: `.xci`, `.nsp` |

Os motores são baixados dos releases oficiais para `engines/`, com versão e SHA-256 fixados em
`electron/engines.cjs`. Nada é redistribuído com o launcher.

**ROMs em `Roms/` e saves (24/12/2026):**

| ROM | Save |
|---|---|
| Yellow, Emerald, FireRed, SoulSilver, Black | Importados de `saves-exemplos/` |
| Ultra Sun, Ultra Moon | Importados para o card e o Bank. As ROMs **não** são criptografadas (a informação antiga estava errada): só a marca do cabeçalho está trocada, e o launcher corrige esse byte ao abrir |
| Crystal, Platinum | Não há exemplo (o de Silver só serve com a ROM de Silver) |

O save de SoulSilver veio de uma versão randomizer. Os saves vazios anteriores estão em
`saves/backups/antes-da-importacao-2026-12-24/`.

**Importar um save:** botão "Usar um save que já tenho" abaixo de Jogar (jogos sem progresso) ou Configurações → Meus jogos → jogo. Aceita `.dsv` do DeSmuME,
confere se é do jogo certo e guarda o anterior em `saves/backups/launcher/`.

### Jogos de 3DS pelo FullDex

`electron/n3ds.cjs` cria `engines/fulldex/pokemon-ds-wide/3ds/<título>/` por jogo (cerca de 1,2 GB) e monta o código **uma vez**
a partir da ROM do usuário (10 a 15 minutos, com porcentagem na tela). Ultra Sun e Ultra Moon já estão montados neste PC.
Em 24/12/2026 os dois abriram pelo launcher com cópias dos saves e chegaram ao mapa. X, Y e ORAS usam o mesmo caminho,
mas não foram testados (sem ROM). O menu do próprio jogo de 3DS não existe em português, mas o de pausa agora é o do launcher.
A ponte acrescenta F11 na abertura e o estado ao fechar: `launcher.state` (Quick Resume) e `launcher-manual.state` (Salvar estado),
cerca de 150 MB cada, separados dos slots do usuário.

### Menu de pausa único

O mesmo menu (`src/player/PauseMenu.tsx`) em todos os jogos do launcher, menos Sun e Moon (Azahar): Continuar, Mochila, Caixas, Pokédex,
Salvar/Carregar estado, Avançar rápido, Cheats, Configurações, Reiniciar e Fechar jogo. Abre com Start ou Esc.
Visual inspirado no de Scarlet/Violet (aprovado por prévias em 24/12/2026): o jogo parado aparece no meio, à esquerda fica a equipe e LB/RB (Q/E)
alternam com os Pokémon da área; ← entra nos cartões e A abre a ficha. A ficha tem dois cartões, Resumo (experiência, treinador, bola, encontro e natureza) e Batalha (atributos, habilidade e golpes com PP): LB/RB trocam de cartão e ↑↓ de Pokémon. Nas Caixas, onde LB/RB trocam a caixa, quem alterna os cartões é o A. O texto das habilidades é nosso (`src/data/abilities.json`, até a 7ª geração, nos quatro idiomas); os nomes de golpes, naturezas e habilidades vêm da PKHeX, que não tem português.

- **Ponte (`electron/shim/`, instalada por `shim.cjs`):** uma DLL nossa no lugar da SDL de cada motor, que repassa tudo à original, guardada ao lado:
  `SDL2.dll` nos do FullDex, `SDL3.dll` nos recompilados de Switch. Ao abrir o menu, ela para o jogo e avisa o launcher por um pipe; o menu é uma
  janela por cima (`electron/overlay.cjs`). As duas vêm prontas no repositório: depois de mexer no código, `node scripts/build-shim.mjs` (usa o gcc
  do FullDex) as refaz, e um teste acusa se alguém esquecer. Sem a ponte, o jogo abre com o menu do próprio programa. Se o motor for
  reinstalado ou atualizado, ela volta na abertura seguinte.
- **Uma janela só:** o launcher fica na tela de carregamento até o jogo ter imagem, some, e volta antes de o jogo fechar. A janela do jogo nasce
  escondida e usa o nome, o ícone e o lugar do launcher na barra de tarefas. Azahar, melonDS e emuladores escolhidos à mão não têm ponte: neles o
  launcher ainda se minimiza depois de 3 segundos.
- **Botões no GBA:** Start e Esc abrem o menu; o START do jogo é X no Xbox, □ no PlayStation, Enter no teclado.
- **Configurações e trapaças do FullDex** (`electron/fulldex-options.cjs`): ele só as lê ao abrir. Ao fechar o menu, o jogo fecha e reabre no mesmo
  ponto (cerca de 1 segundo). O volume muda na hora e fica em `saves/launcher-options.json`.
- **Equipe, área, mochila e caixas** (`src/player/TeamSide.tsx`, `BagAndBoxes.tsx`, dados de `savetool/Companion.cs`): só para consulta.
  Lê a memória do jogo; sem jogo carregado, usa o último save e avisa na tela. Sem Fly, por decisão do autor.
- **Avisos na tela:** sem a dica "Continuando de onde você parou" no nosso player e sem "Estado automático retomado" do FullDex (a ponte esvazia esse
  texto na memória; os avisos de erro continuam). Quem abre um jogo do início ainda vê a dica dos botões.
- **Conquistas:** fora do menu e desligadas. O item só existe no menu do FullDex, em Configurações → Opções avançadas.
- **Limites:** no 3DS os dados são sempre do último save e o lugar não aparece; não há trapaças nem opções de vídeo próprias. Trocar botões nos
  jogos do FullDex ainda abre o menu dele.

**Validado em 24/12/2026** com cópias dos saves e o visual novo: Emerald, FireRed, Black, SoulSilver, Platinum, Ultra Moon, Yellow e Crystal, com o jogo
visível atrás do menu. O lugar foi reconhecido em Emerald, FireRed, SoulSilver, Black e Yellow; no Platinum e no Crystal falta uma partida com Pokémon
para conferir. Falta o controle físico.

#### O que ainda só existe no menu do FullDex (levantamento de 24/12/2026)

| Situação | Itens |
|---|---|
| Já no nosso menu | Estados, cheats, avanço rápido, volume, Pokédex, equipe, mochila, caixas, área, imagem e regras do jogo |
| Trazido agora | DS: nitidez 3D, 60 quadros, nitidez em cena pesada, volume da música e dos efeitos, som no avanço rápido, avanço inteligente, repetir A. GBA: som no avanço rápido, velocidade das conversas, da bicicleta e do Surf, avisos de shiny e de item |
| Vale trazer (a decidir) | Trocar botões (único motivo para abrir o menu dele), 10 espaços de estado e desfazer o carregamento, voltar no tempo, câmera lenta, próximo chefe e vantagens de tipo, registro de Nuzlocke, zoom, restaurar backup do save |
| Sem motivo para trazer | Conquistas, jogo pela internet, relógio FullDex Nav, painéis sobre o jogo, segunda tela, ajustes de placa de vídeo |

### Quick Resume

Ao fechar pelo menu ou pela janela, o jogo volta de onde parou, e a tela de carregamento lembra o código de reset da franquia.
`saves/launcher-resume.json` guarda o SHA-1 do save no fechamento: se o save mudou (Bank, importação), o jogo abre do início.
"Abrir do início" fica abaixo de Continuar. Vale para GB/GBC (nosso player), DS/GBA (FullDex, `auto_state`/`auto_resume`) e 3DS pelo FullDex (ponte acima).
No GBA, um estado fechado na tela de título volta sem widescreen (limite do FullDex); dentro do mapa volta normal.

## Visual

- **Cores por jogo** (`src/domain/theme.ts`): painel, item escolhido e seta. Valem no menu de pausa, na seleção de jogos e em cada lado do Bank; Configurações,
  Pokédex e Créditos do launcher ficam no verde e dourado dele. Um teste confere se os textos são legíveis em todas.
- **Peças comuns** (`src/ui.css`, `src/components/ui.tsx`, `MenuView.tsx`, `MonCard.tsx`): painel, cartão, linha, abas, legenda e ficha, usadas no launcher e nos jogos.
- **Tamanhos** em `rem`, que acompanha a tela (16px em 1920 × 1080) vezes o tamanho escolhido nas Configurações. `src/domain/fit.ts` marca as janelas apertadas.
- **Ícones dos itens:** `pokesprite-images`, copiados para `public/items/` por `sync-assets.mjs`; `src/domain/items.ts` acha o arquivo pelo nome. Sem ícone, só o nome.

## Card do treinador, Bank e Pokédex

- `savetool/` (C#, PKHeX.Core 26.12.2, GPL-3.0) lê e altera os saves; `electron/trainers.cjs` o chama.
  `scripts/build-savetool.mjs` compila para `tools/savetool/` e, se faltar, baixa o SDK do .NET 10 para `tools/dotnet/`.
- **Card:** treinador, ID, tempo, insígnias, Pokédex, dinheiro e equipe, na seleção de jogos.
- **Bank:** dois lugares lado a lado (jogos ou caixas do launcher), com a equipe do jogo sempre visível embaixo. Como nos jogos:
  menu de opções (Enter/A), pegar e soltar (R/Y), marcar vários (S/X, Ctrl ou Shift + clique), trocar de caixa (Q E/LT RT) e
  arrastar com o mouse (parar sobre uma seta vira a caixa). Soltar sobre outro do mesmo jogo troca os dois; em outro jogo, vai
  para a casa livre seguinte. Só pede confirmação quando a troca muda o Pokémon. Também aceita
  mandar para jogos mais antigos: o Pokémon é adaptado (golpes, item, habilidade, apelido) e a tela avisa antes o que muda.
  Espécie que não existe no jogo de destino é recusada. Os adaptados não são "oficiais" para uso online.
- **Caixas do launcher:** sem limite (sempre sobra uma vazia no fim), em `saves/launcher-bank.json`, independentes dos jogos, no formato original de cada Pokémon.
- **Pokédex do launcher:** soma os saves e as caixas; o registro não se perde quando o Pokémon sai. Mostra tipos, atributos, evoluções, golpes e onde encontrar.
  Também abre a Pokédex de cada jogo, na ordem regional (`src/domain/regionalDex.json`, dados da PokeAPI, BSD-3), com vistos e
  capturados do save. Filtros: situação, tipo, letra, região e ordem (número, nome, peso, altura).
- **Campeão:** card dourado com a equipe do Hall da Fama quando o save registra a vitória, com níveis até a 6ª geração (Diamond a SoulSilver e X a
  Alpha Sapphire desde 24/12/2026). Sun a Ultra Moon só guardam as espécies: sem nível na tela. Black/White mostram "História concluída" depois da
  batalha final (a Pokédex Nacional é liberada ali); a Liga de Unova só vem depois.
- **Segurança:** os saves são copiados para `saves/backups/launcher/` antes da primeira troca (e de novo a cada 5 minutos ou se
  o arquivo mudar por fora); nenhum Pokémon pode sumir ou se repetir (contagem antes e depois); o resultado é relido antes de gravar;
  o destino é gravado primeiro (uma queda duplica, nunca apaga); nada muda com um jogo aberto.
- Estados salvos antigos desfazem a troca: os nossos vão para os backups; os do FullDex ficam e a tela avisa.
- Ícones: `pokesprite-images` (MIT) até a 8ª geração; a 9ª fica em `Assets/_standard/icones-gen9`, feita das artes da PKHeX (sem arte brilhante, vale a comum).

### Pontos do GBA que o FullDex não guarda

- O FullDex toma um ponto retomado numa tela estreita (abertura, caixas do PC) por um "sem widescreen" e deixa de guardar o Quick
  Resume até o jogo fechar. Ele avisa em `game.log` ("not kept as the automatic state"); `overlay.cjs` lê isso (`watchPoint`).
- Na abertura não há progresso: o jogo recomeça sozinho. No meio da partida, ao fechar (menu ou janela), o launcher salva pela vaga
  manual, devolve a vaga como estava e grava o ponto como estado automático (`keepPoint`, `writeAutomatic`).
- O widescreen vale no mapa; abertura, caixas e outras telas têm faixas dos lados. É do FullDex.
- Mudar o formato da imagem no GBA pode reabrir no último save: o estado só serve na mesma largura. O menu avisa.
- "Salvar estado" confere se o arquivo mudou antes de dizer que salvou. Enquanto a ponte aperta teclas, as da pessoa não valem.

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
| Bill | Fecha uma versão (número, notas, etiqueta) e sobe para o GitHub, só quando o autor manda | `scripts/publica-versao.mjs` |

### Rodadas do Ash

Em 24/12/2026 ele configurou três jogos com saves, trocou um Pokémon e mudou o idioma; os tropeços foram corrigidos.
Na segunda rodada (mesmo dia) ele achou e foram corrigidos: save importado antes de escolher a ROM sumia (o arquivo com o id
do jogo agora continua valendo); CONTINUAR abria do início (o estado era carregado antes do primeiro quadro); Pokédex 151/151
num cartucho sem jogo salvo; aviso do Bank não clicável. **Em aberto:** com o card na tela não há atalho para trocar o save
(só em Configurações → Meus jogos); a linha do tempo tem anos repetidos (dois "2004"), o que depende da faixa de logos.
Na terceira rodada (Bank e Pokédex novos) ele cumpriu os seis objetivos; foram corrigidos: legenda do rodapé agora clicável,
marcar vários com um clique cada, moldura dupla ao passar do mouse para o teclado, menu sobre o rodapé e textos.
Na quarta rodada (menu de pausa único) ele cumpriu os seis objetivos. Corrigido: a dica dos botões some só depois que a pessoa aperta A.
As caixas do Yellow estão mesmo vazias no save.

**Importar um save do DeSmuME (`.dsv`):** com o jogo fechado, gravar os primeiros 524288 bytes como
`saves/<nome-da-rom>.sav` e afastar os `.sav.state*` antigos.

## Jogos de GB e GBC dentro do launcher

Red, Blue, Yellow, Gold, Silver e Crystal abrem numa janela do próprio launcher
(`electron/player.cjs` + `src/player/`). O `mGBA.exe` não é mais usado: ele não configurava os botões
do controle e não permite um menu nosso.

- **Menu:** Start do controle ou Esc, em blocos como o do FullDex: Continuar, Salvar/Carregar estado,
  Avançar rápido, Configurações (Controles, Vídeo e som) e Fechar jogo. O estado fica em `saves/<rom>.state`
  e carregar um estado não troca o `.sav`.
- **Reiniciar:** o menu aperta A + B + START + SELECT pelo usuário. **Avançar rápido:** segurar RT/R2.
- **Pokédex e trapaças** (`src/player/memory.ts`, `cheats.ts`): lidas e escritas na memória do jogo; a lista segue a do FullDex (GPL-3.0) e os
  endereços vêm do projeto pret. Andar pelas paredes para nas bordas do mapa (sair dele travava o jogo).
  Conferidas no Yellow: paredes, dinheiro, insígnias e Pokédex. As demais e as da 2ª geração só têm teste automático.
- **Laterais:** o próprio jogo desfocado.
- **START do jogo:** X no Xbox, □ no PlayStation, Enter no teclado. Tudo remapeável, menos o Esc.
- **Vídeo:** tela cheia, tamanho da imagem e filtros (nítido, suave, cores do console, LCD, linhas de TV).
- **Save:** gravado no arquivo assim que o jogo salva; o da sessão anterior fica em `saves/backups/*.anterior.sav`.
- Emulador próprio em Configurações continua valendo e, nesse caso, o menu do launcher não aparece.

**Validado em 24/12/2026** com Crystal e Yellow e controles simulados; falta o teste com controle físico.

## Idiomas

Interface e textos do catálogo em PT-BR, inglês, espanhol e japonês (Configurações → Idioma).
Textos da interface em `src/domain/i18n.ts`; sinopses em `src/data/catalog.i18n.json`.
O japonês **não foi revisado por falante nativo**. O idioma do launcher não muda o idioma do jogo (vem da ROM).
O menu de pausa segue o launcher. O do FullDex (Opções avançadas) também, nos jogos de DS (`list_lang`); nos de GBA ele só existe em inglês.

## Plug and play (FullDex)

Antes de abrir, `electron/fulldex-config.cjs` grava em `saves/ssrecomp.cfg` as opções que desligam os
extras (avisos) e faz o Start do controle abrir o menu (DS).
Os HUDs de equipe e mapa ficam desligados: em widescreen cobrem os nomes na batalha.

**Widescreen e segunda tela (resolvido em 24/12/2026):** aberto direto num jogo, o FullDex precisa de
`--funcs data/funcs/<código>.txt` e `--jit` (`electron/launch.cjs`). Sem a tabela ele não reconhece as
cenas e desliga as duas coisas. HeartGold e SoulSilver têm a tabela embutida.
Com ela, FIGHT/POKÉMON/BAG/RUN aparecem sobre a batalha e são usados pelo controle; para o resto da
tela de toque, o analógico direito move um cursor e o gatilho esquerdo toca.

## Som, música e carregamento

- Abertura: qualquer tecla (menos F11), clique ou botão do controle passa cada tela; não há mais o botão Pular.
- Seleção de jogos: brilho na cor da versão, Pokémon flutuando e linha do tempo com miniaturas.
- Som ao navegar: sintetizado em `src/domain/audio.ts`.
- Com um jogo aberto, o launcher sai da tela e não reage a teclado, controle ou mouse até o jogo fechar.
- Tamanho da interface: Configurações → Tela, ou Ctrl + / Ctrl − / Ctrl 0 (60% a 160%).
- A música toca só na seleção de jogos (não na abertura nem no Start) e para com um jogo aberto.
- Música de fundo: arquivos do próprio usuário em `music/` (fora do Git; o projeto não distribui trilhas).
- Tela de carregamento com o cenário da região, o Pokémon da capa e um painel com logo e barra na cor do jogo; botão Jogar na cor da versão.
- **Aguardando decisão do autor:** ano em destaque e faixa de logos (só prévias, não implementados).

## GitHub

Repositório **privado** `BrunoNogPin/Pokemon-Collection-Launcher` (remoto `origin`, branch `main`).
Contém as artes de `Assets/`, então não deve ser tornado público. Saves, ROMs, motores e músicas não sobem.

**Versões:** o agente Bill usa `scripts/publica-versao.mjs`. `confere` só olha; `prepara` muda o número em `package.json`, escreve `VERSOES.md`,
faz o commit e a etiqueta `vX.Y.Z`; `envia` sobe o ramo e a etiqueta juntos. O script recusa repositório público, arquivo proibido em qualquer
commit novo (mesmo já apagado), arquivo acima de 50 MB e alteração sem commit. Conserto sobe o último número; novidade, o do meio.

## Artes de personagens

`scripts/sync-assets.mjs` corta a sobra transparente de Pokémon e treinadores, para centralizar e manter a escala, e gera em `public/assets`
versões WebP de até 1600 pixels (16 MB no total; eram 104 MB em 25/12/2026). Os originais não mudam. Em 24/12/2026 os recortes de Gold (partes brancas furadas), Lucas e Hilbert (contorno
branco) foram refeitos em `Assets/_standard/trainers`; as versões antigas estão no histórico do Git.

## Código

- `electron/`: `main.cjs` (janela e IPC), `preload.cjs` (ponte), `launch.cjs` (escolha do motor),
  `roms.cjs` (reconhecimento), `engines.cjs` (instalação).
- `src/`: interface React. Catálogo em `src/data/catalog.json`.
- Artes: [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md). Os originais estão em `Assets/_standard/` (no repositório privado).

## Pedidos ainda não atendidos (do `Ideia.txt`)

| Pedido | Situação |
|---|---|
| Card de campeão | Feito |
| Transferir Pokémon (PKVault/PKForge) | Feito na aba Bank, com PKHeX.Core |
| Fundo para cada jogo | Parcial: um fundo por região |
| Mapa da região e mapa-múndi por região | Não feito |
| Licença do treinador | Feito como card do treinador |
| Ordenar por região e cronologia | Só por lançamento (região foi removida em 14/10) |
| Menu de pausa próprio (proporção, CRT, bilinear) | Feito em todos os jogos, menos Sun e Moon |
| Box art, letterbox | Adiados pelo autor em 24/12/2026 (dependem das ROMs) |
| Pasta de keys/BIOS nas Configurações | Não feito (campo sem efeito foi retirado) |
| Todos os saves em `saves/` | Parcial (ver tabela acima) |
| Legenda de controles e navegação por controle | Feito; só as janelas de escolher arquivo pedem teclado/mouse |
| Visual de coletânea (referências em `Ideias de Menus/`) | Parcial: faltam ano grande e faixa de capas |

Também pendente: revisar datas, sinopses e créditos do catálogo (marcados como não verificados).

## Jogos de Switch

### Recompilados

`electron/recomp.cjs` abre oito jogos por programas de código aberto (MIT) que montam o jogo no PC a partir da cópia da pessoa.
O launcher baixa só o programa, do release oficial e com SHA-256 fixado; o jogo nunca.

| Jogo | Projeto | Versão do jogo | Cópia aceita |
|---|---|---|---|
| Scarlet, Violet | `didslima/PokeV-Recomp` | 4.0.0 | `.nup` ou pasta extraída |
| Legends: Z-A | `Hexveil404/PokeZ-ARecomp` | 1.0.0, 2.0.0, 2.0.2 (e 2.0.1, ver abaixo) | `.nup` ou pasta extraída |
| Let's Go, Pikachu!/Eevee! | `WeslieDE/AnotherLetsGoRecomp` | 1.0.0, 1.0.2 | `.nup` ou pasta extraída |
| Legends: Arceus | `MrWifi1143/PLA-Recomp` | 1.1.1 | `.nup` ou pasta extraída |
| Sword, Shield | `raulzrrs/swsh-recomp` | 1.3.2 | `.nup` ou pasta extraída |

- **Pasta extraída:** a que tem `exefs` e `romfs`, com a atualização já aplicada. As cópias são reconhecidas sozinhas em `Roms/`.
- **"Sem chaves" vale só para esses dois formatos**, que já estão abertos. `.xci` e `.nsp` são cifrados: o launcher não lida com chaves e
  pede a outra cópia (ou usa o emulador escolhido em Configurações).
- **Escolha à mão:** o `.nup`. A cópia de outro jogo, versão ou tipo é recusada na hora, sem perder a anterior. A pasta extraída vale pela
  pasta `Roms/`.
- **`.nup` em Let's Go, Arceus, Sword e Shield:** os programas deles só leem a pasta, então o launcher abre o `.nup` antes (`electron/nup.cjs`),
  em `engines/recomp-data/<jogo>/origem/`, apagada no fim. Cada arquivo é conferido pelo SHA-256. Só em Sword e Shield a DLC do `.nup` é copiada
  para `extracted/aoc/<ID>/`.
- **Z-A 2.0.1:** o ZA Recomp não a lista, mas todos os endereços que ele usa da 2.0.2 têm o mesmo código na 2.0.1. O launcher importa a cópia com o
  `zaimport` dele e troca, só na cópia de trabalho, os 8 primeiros bytes do ID de compilação pelos da 2.0.2 (`SAME_ADDRESSES`, em `roms.cjs`).
  O jogo se apresenta como 2.0.2. O `.nup` da pessoa não é alterado.
- **Preparo único:** 10 a 40 minutos e de 6 a 18 GB por jogo (com `.nup` em Let's Go, Arceus, Sword e Shield, até o dobro durante o preparo), em `engines/recomp-data/<jogo>/`. Refeito se a cópia ou o motor mudar.
- **Save:** `saves/<jogo>.sav`, sincronizado com a pasta do jogo antes de abrir e depois de fechar (vale o mais novo; o outro vai para
  `saves/backups/launcher/`). Card, Pokédex e Bank funcionam como nos demais.
- **Menu de pausa:** o mesmo dos outros jogos, com Start (toque), Esc ou o botão Guia. Segurar o Start por um instante aperta o + do jogo.
  Equipe, mochila, caixas e Pokédex são do último save. Sem estados salvos, avanço rápido, trapaças nem Quick Resume. Reiniciar fecha e reabre o jogo.
- **Configurações do recompilado no menu** (`electron/recomp-options.cjs`): Gráficos, Vídeo e som, Jogabilidade e Controles, com as opções que cada um dos
  cinco programas tem. Vão para o `larecomp.ini` e valem na hora; as que pedem reabertura avisam na tela. Trocar botões, mods e o resto
  continuam no menu do programa, em Opções avançadas.
- **Registro para diagnóstico:** `engines/recomp-data/<jogo>/logs/launcher.log`.
- **Programas que se reabrem:** Let's Go, Arceus e Sword/Shield às vezes acham ocupado o endereço de memória de que precisam (no Arceus, 5 de
  40 aberturas) e se reabririam num processo solto. O launcher impede isso com `LARECOMP_REEXEC=20` e tenta de novo ele mesmo. No Arceus, a
  "Tela de título" do menu também reabre o programa: o launcher espera o último fechar antes de trazer o save.
- **Sword e Shield** não têm preparo por comando: a janela do programa fica oculta, com `LARECOMP_SETUP_DIR`, e o andamento sai dos arquivos dele.
- **Conferido em 25/12/2026:** instalação, preparo com erro, abertura e save com os programas reais, usando cópias falsas; importação e
  leitura dos saves reais de `saves-exemplos/`. O `.nup` real de Z-A
  extraído pelo `nup.cjs` ficou idêntico ao que o `zaimport` extrai.
- **Primeiro jogo de Switch rodando (25/12/2026):** Z-A 2.0.1 com a DLC, na RTX 2060: montagem em 15 minutos, primeira abertura com cerca de 2 minutos
  de preparo dos efeitos gráficos, 30 quadros estáveis do menu até a estação de Lumiose. O save automático voltou para fora do jogo e o card o leu.
  O menu de pausa, as configurações, o reinício e o fechamento foram conferidos nele com `scripts/testa-jogo.mjs`.
  **Ainda não testado:** os outros sete jogos com uma cópia real (neles, a ponte e as opções foram conferidas só pelo código dos programas), partidas longas de Z-A e a DLC em Sword e Shield.
- **Cache no SSD:** ao abrir, esses jogos leem milhares de arquivos pequenos (`cache/`, 1 GB no Z-A). No HD, com download em andamento, isso levou
  133 s. Com o launcher num HD e o Windows num SSD, `electron/fast-cache.cjs` passa essa pasta para
  `%APPDATA%/pokemon-collection-launcher/cache-switch/<jogo>` quando o jogo fecha e deixa um atalho no lugar. Precisa sobrar 10 GB no SSD.
- **iniciar.bat** só monta o launcher de novo quando algo mudou (`scripts/build-needed.mjs`).
- **Maturidade, segundo os autores:** Shield nunca foi testado e ninguém terminou Sword no SwSh Recomp; o PL:A Recomp para Windows só foi testado no Wine.
- O ZA Recomp não dá suporte a launchers de terceiros: antes de relatar um erro lá, repetir abrindo o `lasrecomp.exe` direto.

Avaliados e deixados de fora: `raulzrrs/letsgo-recomp` (sem preparo por comando), `voerasdotcom/swsh-recomp` (mais antigo),
`itskimo/LodeStar-Recomp` (Arceus; instalador próprio), **Tera Recomp** (exige `prod.keys` e firmware, e está em alfa inicial) e **gabrielsem16-bot/PokeZ-ARecomp**
(cópia do ZA Recomp parada em 30/10/2026, sem versões para baixar).

### Brilliant Diamond, Shining Pearl e o que vale para todos

- **Pronto:** escolher arquivo e emulador, importar save (até 16 MB), card, ficha, Pokédex regional, lugares e Bank nos dez jogos.
- **Let's Go:** a equipe são casas das caixas. O Bank recusa mexer nela (`PARTY_SHARED`) e fecha os vãos como o jogo faz.
- **Insígnias:** só Sword e Shield; os outros não mostram o campo.
- **Emulador externo:** guarda o save na pasta dele, e o Bank mexe na cópia importada. Sem menu de pausa nem Quick Resume.
- **Regra do projeto:** o launcher não baixa nem indica jogos, chaves, firmware ou emulador de Switch.

Brilliant Diamond e Shining Pearl não têm recompilado para Windows: `sanixmon/bdsp-linux` é só para Linux e só Brilliant Diamond, e
`Deleter08/BDSP-Recomp` é só para celular.

## Próximos passos

1. Testar o menu de pausa com o controle físico, principalmente o X como START no Emerald e no FireRed.
2. Testar em batalha as trapaças ainda sem teste no jogo, e as da 2ª geração.
3. Testar X, Y, Omega Ruby e Alpha Sapphire quando houver ROM.
4. Switch: abrir com uma cópia de verdade os outros sete jogos recompilados, conferindo o menu de pausa e as configurações de cada um.
