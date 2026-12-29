# Programas adaptados por nós (forks)

Um fork é uma cópia do código de outro projeto, com mudanças nossas. Hoje há um: o **FullDex**, que passou a abrir os jogos de Game Boy em tela larga e a mostrar melhor os de DS numa tela só.

## Como funciona

- O programa original continua instalado e **não muda**. O nosso, `Pokemon Fulldex Launcher.exe`, fica ao lado dele. Abre os jogos de DS e de GBA e, enquanto "Game Boy em tela larga"
  estiver ligado no Menu, Red, Blue, Yellow, Gold, Silver e Crystal. Só o 3DS segue no original. Sem o nosso, tudo volta ao original.
- No Git ficam só as nossas mudanças, em `fulldex/*.patch`, uma por arquivo. O código e o que sai da compilação vão para `codigo/`, fora do Git.
- A base é a versão 1.9.3 do FullDex (`BASE`, em `scripts/fork.mjs`).

## Comandos

| Comando | O que faz |
| --- | --- |
| `node scripts/fork.mjs prepara` | Baixa o código e as peças (cerca de 1,5 GB) e aplica as nossas mudanças |
| `node scripts/fork.mjs compila` | Compila e põe o programa ao lado do original. A primeira vez leva uns 10 minutos |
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

## Tabelas dos jogos de Game Boy

`ferramentas/gb-tabelas.py` gera `gba/frontend/gb_look_tables.h` a partir de `ferramentas/gb-cores.txt` (a cor de cada quadradinho dos mapas),
`ferramentas/gb-bonecos.json` (a de cada pessoa) e dos arquivos `.sym` das desmontagens `pret/pokered`, `pokeyellow`, `pokegold` e `pokecrystal`, em `codigo/simbolos`.
