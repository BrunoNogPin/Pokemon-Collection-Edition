# Programas adaptados por nós (forks)

Um fork é uma cópia do código de outro projeto, com mudanças nossas. Hoje há um: o **FullDex**, que passou a abrir os jogos de Game Boy em tela larga.

## Como funciona

- O programa original continua instalado e **não muda**. O nosso, `Pokemon Fulldex Launcher.exe`, fica ao lado dele e abre só Red, Blue, Yellow, Gold,
  Silver e Crystal, quando "Game Boy em tela larga" está ligado no Menu. DS, GBA e 3DS seguem no original.
- No Git ficam só as nossas mudanças, em `fulldex/*.patch`, uma por arquivo. O código e o que sai da compilação vão para `codigo/`, fora do Git.
- A base é a versão 1.9.3 do FullDex (`BASE`, em `scripts/fork.mjs`).

## Comandos

| Comando | O que faz |
| --- | --- |
| `node scripts/fork.mjs prepara` | Baixa o código e as peças (cerca de 1,5 GB) e aplica as nossas mudanças |
| `node scripts/fork.mjs compila` | Compila e põe o programa ao lado do original. A primeira vez leva uns 10 minutos |
| `node scripts/fork.mjs guarda` | Grava em `fulldex/` as mudanças que estão em commit em `codigo/fulldex` |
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
