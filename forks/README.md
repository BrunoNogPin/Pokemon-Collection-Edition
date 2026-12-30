# Programas adaptados por nós (forks)

Um fork é uma cópia do código de outro projeto, com mudanças nossas. Hoje há um: o **FullDex**, que passou a abrir os jogos de Game Boy em tela larga e a mostrar melhor os de DS e os Ultra de 3DS numa tela só.

## Como funciona

- O programa original continua instalado e **não muda**. O nosso, `Pokemon Fulldex Launcher.exe`, fica ao lado dele. Abre os jogos de DS e de GBA e, enquanto "Game Boy em tela larga"
  estiver ligado no Menu, Red, Blue, Yellow, Gold, Silver e Crystal. Sem o nosso, tudo volta ao original.
- O programa de 3DS não tem código aberto e segue o original. A peça que arruma as telas dos jogos de Alola (`tools/pc/usum-addon`) tem: a nossa se chama `SDL2_fulldex_launcher.dll`.
- No Git ficam só as nossas mudanças, em `fulldex/*.patch`, uma por arquivo. O código e o que sai da compilação vão para `codigo/`, fora do Git.
- A base é a versão 1.9.3 do FullDex (`BASE`, em `scripts/fork.mjs`).

## Comandos

| Comando | O que faz |
| --- | --- |
| `node scripts/fork.mjs prepara` | Baixa o código e as peças (cerca de 1,5 GB) e aplica as nossas mudanças |
| `node scripts/fork.mjs compila` | Compila e põe o programa ao lado do original. A primeira vez leva uns 10 minutos |
| `node scripts/fork.mjs telas3ds` | Compila só a peça das telas de 3DS, em segundos. Precisa do `tools/vulkan`, que `scripts/build-shim.mjs` também usa |
| `node scripts/fork.mjs guarda` | Grava em `fulldex/` as mudanças que estão em commit em `codigo/fulldex`, com as feitas em `codigo/pecas/mgba` |
| `node scripts/fork.mjs novidades` | Diz se saiu versão nova do original e se as nossas mudanças encaixam nela |

`prepara` precisa do Python, da ROM americana de SoulSilver em `Roms/` (só para as tabelas de endereços) e de um jogo de 3DS já montado (é dele o compilador).

## Mudar alguma coisa

1. Editar em `codigo/fulldex`, na ramificação `launcher`, e testar com `compila`.
2. Fazer um commit lá, com uma mudança por commit, em inglês (para poder ser oferecida ao autor).
3. `guarda`, e commit dos remendos aqui.

## Receber uma versão nova do original

1. `novidades` diz se há versão nova e quais arquivos dão conflito.
2. Em `codigo/fulldex`: `git rebase --onto <versão nova> <versão antiga> launcher`, e resolver o que aparecer.
3. Trocar `BASE` em `scripts/fork.mjs`, depois `compila`, testar e `guarda`.

O FullDex instalado pelo launcher precisa ser da mesma versão, porque o nosso usa as peças da pasta dele.

## Licença

O FullDex é GPL-3.0 e o mGBA, que ele usa, é MPL-2.0. Usar em casa não exige nada. **Quem entregar o programa adaptado a outra pessoa tem de oferecer o
código junto**: o do FullDex 1.9.3 e estes remendos. Por isso ele não vai no `.zip` do launcher, e a opção só aparece no Menu de quem o compilou.
A pasta `codigo/fulldex/gen` recebe código tirado da ROM: nunca vai para o Git, e `prepara` a apaga.

## Mudanças de hoje

1. **As laterais não piscam ao andar para a direita.** O FullDex comparava as laterais com a tela e, em parte de cada passo para a direita, concluía que não havia mapa.
2. **Os jogos de Game Boy abrem direto.** O FullDex esperava um save de 128 KB, o tamanho dos de GBA, e parava num aviso de defeito.
3. **Opções dos jogos de Game Boy** (`gba/frontend/gb_play.h`): texto instantâneo, TM que não gasta, correr segurando B e os cheats do launcher. As trocas são feitas só na
   memória, e só quando os bytes do jogo são os esperados: num jogo modificado, a opção não faz nada.
4. **Imagem dos jogos de Game Boy** (`gba/frontend/gb_look.h`): cores, dia e noite, câmera afastada e Pokémon seguidor. O fundo dos lados, também no GBA, está em `sides.h`.
5. **DS** (`frontend/main.cpp`): na tela larga (`wide`, fora do 4:3), o fundo do menu continua no lugar das faixas pretas (`MenuFill`, em `merged.h`, com as regras de
   cor e de desenho repetido em `menufill.h`, que o Game Boy e o GBA também usam); no tamanho original, os lados ficam pretos. `touch_panel` mostra a tela de toque num canto ao andar. O cursor de toque não
   sai mais da tela de toque, e as cores de batalha que o launcher trocava na memória estão no código (`sm_buttons.h`).

6. **Ultra Sun e Ultra Moon** (`tools/pc/usum-addon/usumfix.c`): a tela de salvar aparece por cima do jogo (`beside_*`; `usumfix_save_off.txt` na pasta do jogo desliga);
   o menu do X sem caixas reconhece o fundo azul de Ultra Moon; e a mochila acesa na batalha não atrapalha mais o botão Pokémon.
7. **Sun e Moon** (mesmo arquivo, `game_sm`): o programa só mostra os menus deles com a tela de baixo ligada, e a põe ao lado do jogo encolhido. A ponte (`bottom_event`, em
   `electron/shim/sdl2.c`) a liga sempre que some, e a peça desenha os menus por cima do jogo: num canto de cima no mundo (`beside_*`), no de baixo na batalha, na equipe e na mochila (`corner_on`).
   O rosto do Rotom (`rotom_map`) e as telas sem nada para apertar (`busy`) ficam escondidos; `usumfix_map` é a conversa entre as duas.
8. **Batalha com desenho nosso em Ultra Sun e Ultra Moon** (`tools/pc/usum-addon/usum_own.h`): comandos numa barra e golpes dois a dois. `mem_find` acha na memória do jogo os nomes dos golpes (que também dizem o idioma) e a
   fonte dele; `read_move` reconhece nome, PP, tipo e efeito na imagem da tela de baixo, comparando com essa fonte. Se um golpe não for reconhecido, volta a montagem com as peças do jogo (`lay_moves`).
   `usumfix_pieces.txt` na pasta do jogo escolhe essa montagem; `usumfix_off.txt`, o original. As setas: a ponte pergunta a `usumfix_key` o que cada aperto faz, e A toca na tela de baixo o que está marcado.
   As peças e as letras (`usum_ui.bin` e `usum_ui.h`) saem de `node forks/ferramentas/menus-3ds.mjs <fredoka.woff2> <pasta usum-addon>`. Letras: Fredoka, licença livre OFL. Nada do jogo vai junto.
9. **Páginas das telas nos oito jogos de 3DS** (`usum_pages.txt` e `usum_pages.h`, na mesma pasta): cada tela conhecida é uma página, reconhecida pela cor de 14 pontos das duas telas, com o que
   desenhar no lugar (1920x1080) e onde cai cada toque. As linhas `own` são o desenho nosso; as `pieces`, as peças do jogo em outra disposição; `both`, as duas. Resumo, Pokédex, cartão e álbum ficam com as
   duas telas como são, com as bordas preenchidas. Menu que nenhuma página conhece usa a `any`, com o mesmo arranjo. Da abertura à escolha do save aparecem as duas telas (`page_opening`).
   Só com as telas em "Uma tela só" e OpenGL. Para mexer: `usumfix_debug.txt` na pasta do jogo faz valer o `usumfix_pages.txt` dela, sem recompilar.
   `forks/ferramentas/paginas-3ds/` tem o gerador (`gera1.py`, `gera2.py`) e o ensaiador (`ensaia.py saida.jpg [página]` monta as páginas sobre fotos; `ensaia.py pontos` escolhe os pontos). As fotos são do jogo da
   pessoa e ficam em `forks/codigo/teste-3ds/telas`, fora do Git: rode de lá.

## Tabelas dos jogos de Game Boy

`ferramentas/gb-tabelas.py` gera `gba/frontend/gb_look_tables.h` a partir de `ferramentas/gb-cores.txt` (a cor de cada quadradinho dos mapas),
`ferramentas/gb-bonecos.json` (a de cada pessoa) e dos arquivos `.sym` das desmontagens `pret/pokered`, `pokeyellow`, `pokegold` e `pokecrystal`, em `codigo/simbolos`.
