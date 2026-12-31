# DS e 3DS em uma tela só: diagnóstico e projeto

Escrito em 29/12/2026, com o FullDex 1.9.3 e o launcher no commit `ce5c3d2`, antes das mudanças. As propostas 1 a 5 e parte da 6 foram feitas no mesmo dia; o que valeu está em `PLANEJAMENTO.md` e `CHANGELOG.md`. Os números de linha são desse dia e podem andar um pouco.

> Em 30/12/2026 a opção "Menus e letras nítidos" passou a se chamar **Texturas nítidas**, com IA quando há `tools/realesrgan` (`electron/remaster.cjs`), e os oito jogos de 3DS ganharam interface para uma tela (`forks/README.md`, item 9).

## Resumo

- **O mapa e as batalhas já enchem a tela** em todos os jogos testados. O que ainda parece "de portátil" são os menus.
- **DS:** equipe, mochila de batalha, cartão e Pokédex aparecem no meio da tela, com faixas pretas dos lados. A tela de toque (C-Gear, Pokétch) só aparece trocando a imagem inteira.
- **3DS:** quase não há faixas pretas, mas letras, molduras e ícones ficam borrados. Um teste refez essas imagens e o resultado foi bom (proposta 1).
- **Três propostas primeiro:** (1) menus e letras nítidos no 3DS; (2) câmera afastada no DS; (3) fim das faixas pretas no DS.

As propostas 1 e 2 se fazem só no launcher. A 3 precisa que os jogos de DS abram pelo nosso FullDex (seção 4).

### Onde estão as fotos e os scripts

Tudo fora do repositório, em:

`C:\Users\Bruno\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_e576af69-9f48-444a-90d2-e9b082977487\ds-3ds`

Abaixo, `fotos/...` é a pasta `fotos` dali. Os scripts (`ds.py`, `n3.py`, `nitido.py`, `pacote.py`, `junta.py`) estão na raiz dela. Eles apontam para cópias do motor e dos saves no scratchpad da sessão, que pode ser apagado: para repetir, copie de novo o motor e os saves e ajuste os caminhos no começo de cada script. **Nunca aponte para os originais.**

---

## 1. Como funciona hoje

Atalhos: `main.cpp`, `merged.h` e `gpucompose.h` ficam em `forks/codigo/fulldex/frontend/`.

### DS: o que decide a tela

O FullDex usa a visão "uma tela só" (`view=merged`). A cada quadro ele escolhe uma **cena**, uma lista de recortes das duas telas do DS colocados sobre uma tela larga (cerca de 341x192).

| O quê | Onde |
|---|---|
| Escolha da cena (ponto único) | `main.cpp:16807` |
| Cenas de Diamond, Pearl, Platinum, Black, White, B2, W2 | `pickSceneBw2`, `main.cpp:4776-5730` |
| Cenas de HeartGold e SoulSilver | `pickScene`, `main.cpp:5732-6775` |
| Uma tela inteira no meio, com faixas | `only(nome, tela)`, `main.cpp:4780` e `5735` |
| O mesmo, com faixas em cor suave | `alone(nome, tela)`, `main.cpp:4813-4817` (`softBars`) |
| Duas telas lado a lado ou empilhadas | `Stack(...)`, `merged.h:1378` |
| Desenho das faixas suaves | `gpucompose.h:58-62` e `745`; versão sem placa de vídeo em `merged.h:1848` |

| Jogos | Onde a segunda tela aparece | O que incomoda |
|---|---|---|
| Diamond, Pearl, Platinum | Pokétch escondido (`main.cpp:5006`). Botões de luta viram uma tira. Mochila, resumo, opções e mapa já usam `alone` (`4835-4840`) | Mochila e equipe de batalha com faixas pretas (`4954`). Cartão e PC lado a lado, pequenos (`4879`, `4881`) |
| HeartGold, SoulSilver | Menu do START ao lado do mapa. Pokégear, equipe e opções sozinhos | Faixas pretas em equipe e opções (`6706-6709`) e na mochila de batalha (`6718`). Nenhuma cena daqui usa `softBars` |
| Black, White | Tira de batalha. C-Gear escondido | Faixas pretas em equipe (`5516`), cartão (`5518`), mapa (`5514`) e equipe/mochila de batalha (`5064`). Resumo (`5486`) e PC (`5489`) lado a lado |
| Black 2, White 2 | Igual a Black/White. O Dowsing Machine já é um painel de canto que se toca (`5464-5474`) | Igual a Black/White |

**Como se toca na tela de toque do DS**

| Meio | Ação | Onde |
|---|---|---|
| Controle | Analógico direito move a cruz, gatilho esquerdo toca, clique do direito (R3) troca a imagem inteira pela outra tela | `main.cpp:14651-14667`, ligado pelo launcher com `pad_touch=1` em `electron/fulldex-config.cjs:9` |
| Teclado | I/J/K/L movem a cruz; F1 troca as telas; C afasta a câmera | `main.cpp:12833-12845` e `12983` |
| Mouse | Clique direto | `main.cpp:15505-15530` |

Nada disso exige mouse, mas quase nada é explicado na tela.

### 3DS: o que decide a tela

O programa é fechado: não temos o código. Dá para mudar só três coisas:

1. as configurações: `electron/n3ds-options.cjs:18-55` (arquivo `settings.toml`) e as variáveis de ambiente na abertura, `electron/n3ds.cjs:96-101`;
2. o complemento `usumfix` (`forks/codigo/fulldex/tools/pc/usum-addon/usumfix.c`), que redesenha a batalha de Ultra Sun/Ultra Moon;
3. a nossa ponte, `electron/shim/`.

| Jogos | Onde a segunda tela aparece | O que incomoda |
|---|---|---|
| Ultra Sun, Ultra Moon | Menu do X no canto, equipe na altura toda, resumo e mochila em pedaços sobre fundo estendido. ZL mostra o mapa do Rotom ao lado | Letras e ícones borrados. Resumo ocupa só cerca de 57% da altura. Setas do teclado não andam |
| X, Y | Pelo programa: menu do X, mapa, Holo Caster e painéis de equipe e mapa (`companion_party`, `companion_map`) | Só lido, não visto |
| Omega Ruby, Alpha Sapphire | Pelo programa: PlayNav, caixas, Pokédex, mapa | Só lido, não visto |

No 3DS, ZL mostra ou esconde a tela de baixo, R3 toca no ponteiro, L3+L troca as telas e L3+R muda a disposição. **O launcher não explica nada disso**: `layoutOf` devolve `null` para 3DS (`electron/engine-controls.cjs:54-57`), então não há página de controles.

---

## 2. Problemas

### Vistos nas fotos: DS

| # | Problema | Foto | Como repetir |
|---|---|---|---|
| 1 | Faixas pretas na equipe | `fotos/black/menu/00480.jpg`, `fotos/soulsilver/menu/00400.jpg` | START, Pokémon |
| 2 | Faixas pretas no cartão, na página da Pokédex e nas opções | `fotos/black/card/00440.jpg`, `fotos/black/dex/01100.jpg`, `fotos/soulsilver/bag/00300.jpg` | START e o item |
| 3 | Faixas pretas na equipe e na mochila durante a luta | `fotos/black/sub/01500.jpg`, `fotos/black/bagB/00960.jpg`, `fotos/soulsilver/bagB/01050.jpg` | Batalha, Pokémon ou Mochila |
| 4 | Resumo e cartão lado a lado: texto pequeno e um terço da altura vazio | `fotos/black/sum/00800.jpg`, `fotos/platinum/card/00300.jpg` | Equipe, Resumo |
| 5 | Lista da Pokédex do Black em coluna estreita, com o título cortado | `fotos/black/dex/00780.jpg` | START, Pokédex |
| 6 | C-Gear e Pokétch só aparecem trocando a tela inteira: não dá para andar olhando | `fotos/black/flip/00100.jpg`, `fotos/platinum/flip/00100.jpg` | R3 no mapa |
| 7 | A cruz de toque sai da tela de toque e vai para a faixa | `fotos/platinum/flip/00300.jpg` | R3 e analógico direito para o lado |
| 8 | A opção "Afastar a câmera com o analógico direito" não afasta no controle: o clique troca as telas | `fotos/black/zoomT/00120.jpg` | Opção ligada, R3 no mapa |
| 9 | Nomes dos golpes pequenos na tira de batalha | `fotos/black/cmd/00900.jpg`, `fotos/black/sunm/00640.jpg` | Batalha, Lutar |

O problema 8 vem de `main.cpp:14647`, que só afasta a câmera sem `pad_touch`, e o launcher sempre liga `pad_touch`.

**Já está bom, e serve de modelo:** mochila e opções do Platinum com faixas suaves (`fotos/platinum/bag/00300.jpg`); menu do START em painel lateral.

### Vistos nas fotos: 3DS (Ultra Moon)

| # | Problema | Foto | Como repetir |
|---|---|---|---|
| 10 | Letras, molduras e ícones borrados ou serrilhados | lado esquerdo de `fotos/3ds/antes-depois.png` | X, Pokémon |
| 11 | "Melhorar texturas: IA (pesado)" não faz nada: falta o arquivo `models\textures.txa` e o programa só avisa no log ("no model at"). O Ultra Moon da pessoa está nessa opção | log da cópia e log de 27/12 da pessoa | Escolher IA e abrir o log |
| 12 | No teclado, as setas não andam: chamam a Poké Montaria | `fotos/3ds/anda` | Abrir e apertar uma seta com `dpad = "Dpad"` |
| 13 | Resumo pequeno; abas do topo encostando na borda | `fotos/3ds/equipe/03-resumo.jpg` | X, Pokémon, Resumo |
| 14 | Mochila com muito espaço vazio | `fotos/3ds/mochila` | X, Mochila |
| 15 | O tamanho dos botões do jogo da pessoa é 80, valor que não está na nossa lista; o menu mostra 100% | `n3ds-options.cjs:30` | Abrir o menu de pausa |

### Só lidos no código

- A opção "Botões de batalha" não faz efeito em Ultra Sun/Ultra Moon: o complemento regrava `battle_buttons = false` a cada abertura (`usumfix.c:3975`, chamada em `4020`), a não ser que exista `usumfix_off.txt` na pasta do jogo.
- "Aproximar a câmera nas batalhas" aparece em todos os jogos de DS, mas só funciona em Black, White, Black 2 e White 2 (`main.cpp:15254`).
- `both_versions` aparece só em HeartGold/SoulSilver; o FullDex também o usa em Black/White/Black 2/White 2 (o log do Black confirma: "12 exclusives paired").

---

## 3. Propostas, em ordem de valor

| # | Proposta | Jogos | Precisa de | Tamanho |
|---|---|---|---|---|
| 1 | Menus e letras nítidos | 3DS | só launcher | médio (a primeira parte é pequena) |
| 2 | Câmera afastada | DS | só launcher | pequeno |
| 3 | Fim das faixas pretas | DS | nosso FullDex | pequeno a médio |
| 4 | Pokétch e C-Gear num painel de canto | DS | nosso FullDex | médio |
| 5 | Acertos do 3DS | 3DS | só launcher | pequeno |
| 6 | Mostrar opções que já existem | DS e 3DS | só launcher | pequeno |
| 7 | Letras e golpes maiores | DS | nosso FullDex | médio |
| 8 | Ideias do vídeo para depois | DS | nosso FullDex | grande |

### Proposta 1: menus e letras nítidos no 3DS

**O que muda na tela.** Nomes, números, molduras, ícones e setas deixam de parecer ampliados. Cenários e roupas melhoram menos. Prévia: `fotos/preview-1.png`.

**Por que é possível sem o código do programa.** Ele aceita imagens de alta definição no lugar das do jogo e sabe exportar as originais. Isso foi testado: exportei 119 texturas do Ultra Moon, refiz todas em 4x e o jogo usou as novas. Um teste com as cores trocadas de propósito confirmou que tanto o mapa quanto os menus usam o pacote (`fotos/3ds/tinta.png`).

| Variável de ambiente | O que faz |
|---|---|
| `ZAKURO_HD_DUMP=<pasta>` | grava cada textura nova que aparece, em PNG: `tex1_<largura>x<altura>_<código>_0.png`. A pasta precisa existir |
| `ZAKURO_HD_TEXTURES=<pasta>` | usa os PNGs dessa pasta, com os mesmos nomes, em qualquer tamanho. A lista é lida na abertura |
| `ZAKURO_HD_MISSES=<arquivo>` | lista as texturas sem substituta: código, tamanho e formato (`A4`, `La4`, `Etc1`...) |

Duas condições: `hd_textures = true` no `settings.toml`; e, no teste em que a exportação funcionou, o pacote já tinha um PNG (com a opção desligada e sem pacote, nada foi exportado). Na primeira vez, crie um PNG vazio com nome válido, como `tex1_32x32_0123456789ABCDEF_12.png`. A exportação grava sempre as originais, mesmo com o pacote ligado, e pode ficar ligada junto com ele.

**O tratamento que ficou melhor** combina dois métodos, escolhidos por textura. Os filtros do vídeo também deixam as letras nítidas; elas vão para o outro método porque o resultado é parecido e muito mais rápido (a folha de letras levou minutos nos filtros e segundos no outro):

- **Letras** (uma cor só, com a forma na transparência) **e imagens com lado maior que 256:** `nitido.py`. Amplia 4x com Lanczos; para cada ponto, pega o menor e o maior valor dos 9 vizinhos originais e empurra o valor para um dos dois extremos (força 1,8 e curva suave). Só age onde a diferença passa de 24 a 84 em 255, para não estragar degradês. Desenhos com até 64 cores passam antes por Scale2x.
- **Desenhos e cenários:** os três filtros do vídeo, em sequência (`remaster.py`): cúbica direcional, Kuwahara, contornos ajustados. Os quatro jeitos lado a lado: `fotos/preview-1b.png`.
- **Conserto dos detalhes perdidos** (`mescla.py`): sozinhos, os filtros fecham o "v" de "Lv." (parece um coração) e apagam os olhos dos ícones. Depois de filtrar, reduza o resultado de volta ao tamanho original (média de 4x4, com a cor multiplicada pela transparência) e compare com a textura do jogo, usando o canal que mais mudou. Onde a diferença passar de 40 (total a partir de 70, em 255), use o `nitido.py` no lugar do filtro. Só vale onde os 9 pontos vizinhos são opacos, para o contorno continuar liso. Espalhe a marca por 1 ponto e suavize. Resultado no jogo: `fotos/3ds/mescla.png` (à esquerda sem o conserto, à direita com ele).
- **Regra da separação** (`junta.py`): é letra se, nos pontos visíveis, cada canal de cor varia no máximo 8.
- Texturas que se repetem são ampliadas com 8 pontos de folga nas bordas, para não aparecer emenda. Texturas menores que 8 de lado ou maiores que 1024 ficam de fora.

Comparações: só o meu método contra o original em `fotos/3ds/nit1080.png`; filtros do vídeo contra o meu em `fotos/3ds/video-x-nitido.png`.

**Como fazer, em duas entregas.**

*Entrega A (pequena, já dá ganho).* Em `electron/n3ds-options.cjs:23`:
- tirar `Ai` da lista quando `models\textures.txa` não existir ao lado do programa;
- na abertura (`play`, `n3ds.cjs:88`), se o valor gravado for `Ai` e o arquivo faltar, gravar `Off`. **Nunca `Smooth`:** medido em 29/12/2026 no Ultra Moon, ele vaza cerca de 130 MB de memória de vídeo por segundo (5 GB em 35 s) e o jogo cai para menos de 20 quadros por segundo, em qualquer resolução. Por isso o launcher não o oferece e o desliga a cada abertura.

*Entrega B (média).*
1. Opção nova `sharp_menus` (sim/não), na página de gráficos. Ela não é uma chave do programa: guarde num arquivo do launcher na pasta do jogo, como `data/launcher-hd/ligado.txt`. `readOptions` e `writeOptions` (`n3ds-options.cjs:91` e `99`) precisam aprender a tratar essa opção à parte.
2. Pastas por jogo: `data/launcher-hd/originais` e `data/launcher-hd/pacote`.
3. Em `n3ds.cjs:96-101`, com a opção ligada, passar `ZAKURO_HD_DUMP` e `ZAKURO_HD_TEXTURES` e garantir `hd_textures = true`. **Se a pessoa já tiver um pacote próprio em `data/hd-textures`, não ligar**: a variável tomaria o lugar dele.
4. Módulo novo `electron/sharp-textures.cjs`, num `worker_threads` com um núcleo só. Ao fechar o jogo, refaz as originais que ainda não estão no pacote. Também pode rodar durante o jogo, mas o resultado só entra na próxima abertura.
5. Textos em `src/domain/i18nEngine.ts`, nos quatro idiomas:

```ts
opt_sharp_menus: ['Menus e letras nítidos', 'Sharp menus and text', 'Menús y letras nítidos', 'メニューと文字をくっきり'],
```

6. Explicar no menu: "Melhora conforme você joga: cada tela nova fica nítida na próxima vez que abrir o jogo."

**Custo medido (Ultra Moon, janela de 1920x1080, uma abertura de cada).** Andando: 100% da velocidade com e sem. Ao abrir o menu de equipe: um trecho de 5 segundos caiu para 84%, contra 100% sem o pacote. As duas cópias não eram idênticas (a do pacote estava sem o complemento `usumfix`), então repita a medida. Disco: 27 MB para 119 texturas. Preparação: 26 s no método das letras e 168 s de quatro processos nos filtros do vídeo, em Python sem otimização; em JavaScript é preciso medir.

**Riscos.** O tranco ao carregar pode ser maior em cidades e batalhas: testar antes de ligar por padrão, e tentar 3x ou 2x se incomodar. O pacote cresce com o jogo: mostrar o tamanho e um botão de apagar. As imagens vêm do jogo da pessoa: ficam só no computador dela, nunca em release ou no Git. Letras coladas em desenhos coloridos (a etiqueta "FAINTED") melhoram menos, porque a regra as trata como desenho.

**Como testar.** Teste automático do módulo: textura lisa continua igual, transparência preservada, tamanho exatamente 4x. No jogo, com cópia: `python n3.py junto "" "w14;foto a;X;w1.5;A;w3;foto equipe" OMEGA_WIN_SIZE=1920x1080 "ZAKURO_HD_TEXTURES=<pacote>"`, olhar as fotos e as linhas `speed` do log. Falta testar batalha, cidade e os outros jogos de 3DS.

### Proposta 2: câmera afastada no DS

**O que muda na tela.** Vê-se mais do mapa ao redor do personagem, como já acontece no Game Boy com a opção "Câmera". Antes e depois nos três jogos, com o máximo: `fotos/preview-2.png`.

**Chave.** `zoom_level`, de 0 a 5 (1x a 1,5x). O FullDex já lê (`main.cpp:2103`), aplica (`10787`) e grava. Funciona com `pad_touch` ligado.

**Arquivos.**
1. `electron/fulldex-options.cjs`, em `DS_OPTIONS`, antes de `zoom`:

```js
{ id: 'zoom_level', page: 'video', values: ['0', '3', '5'] },
```

2. `src/domain/i18nEngine.ts`:

```ts
opt_zoom_level: ['Câmera', 'Camera', 'Cámara', 'カメラ'],
val_zoom_level_0: ['Normal', 'Normal', 'Normal', 'ふつう'],
val_zoom_level_3: ['Afastada', 'Further back', 'Alejada', '遠め'],
val_zoom_level_5: ['Bem afastada', 'Far back', 'Muy alejada', 'とても遠い'],
```

3. Resolver a opção `zoom` (`fulldex-options.cjs`, texto em `i18nEngine.ts:213`), que promete o analógico direito e não cumpre. Como ela liga o recurso inteiro, tirar da lista e gravar `zoom=1` quando `zoom_level` for maior que 0.
4. `battle_zoom`: acrescentar `games: UNOVA`.
5. Ajustar `src/domain/fulldexOptions.test.ts`.

**Fica desligada por padrão:** o primeiro valor, `0` (Normal), é o visual original do jogo. Só muda se a pessoa escolher no menu de pausa.

**Tamanho e risco.** Pequeno. Mais mapa na tela pesa mais: conferir a velocidade em cidade grande com 60 quadros ligado. Visto parado em Black, Platinum e SoulSilver, sem andar. No Black, no máximo, surgem dois blocos verdes lisos embaixo, provavelmente telhados perto da câmera: conferir andando e, se incomodar, ficar no nível 3.

**Como testar.** `python ds.py black black.sav.state cam5 - 120 130 zoom_level=5`; em `platinum` e `soulsilver`, usar o estado automático da cópia. Depois, no launcher: mudar no menu de pausa, ver o jogo reabrir no mesmo ponto e conferir `zoom_level` no `ssrecomp.cfg` da cópia.

### Proposta 3: fim das faixas pretas no DS

**O que muda na tela.** Equipe, cartão, mapa, Pokédex, opções e mochila de batalha continuam do mesmo tamanho. O fundo do menu continua nas laterais, nítido, como se ele sempre tivesse sido largo. Prévia (simulada com imagens e camadas reais do jogo): `fotos/preview-3g.png`.

**O que a pessoa pediu:** sem listras, sem desfoque, sem a marca vermelha de seleção vazando e com o quadriculado da equipe do Black continuado.

**Por que o `softBars` do FullDex não serve.** Ele faz a média dos 8 pontos de cada beirada e desfoca. Os botões entram na conta e viram listras (`fotos/preview-bordas.png`, à esquerda).

**Depende de** o DS abrir pelo nosso FullDex (seção 4).

**Chave.** Nenhuma: por decisão do autor, os lados seguem a tela larga (`wide`, fora do 4:3). A `menu_fill` citada abaixo existiu só no primeiro dia.

**Arquivos, no fork (`frontend/main.cpp`).**
1. Campo ao lado de `screenFilter` (`1924`): `bool menuFill = true;`
2. Leitura ao lado de `2095`: `else if (k == "menu_fill") menuFill = v == "1";`
3. Gravação ao lado de `2254`: `f << "menu_fill=" << menuFill << "\n";`
4. Campo novo na cena, em `merged.h` ao lado de `softBars` (`173`): `int edgeBars = -1;` (a tela de onde saem as cores).
5. Um ponto só cobre todas as famílias, nas telas que aparecem sozinhas. Logo depois de escolher a cena (`16807`) e do bloco que pinta telas de uma cor (termina perto de `16843`):

```cpp
// Bars beside a menu: its background's colours carried on past the edges, the buttons left out.
if (cfg.menuFill && picked.items.size() == 1 && !picked.wide && picked.bgScreen < 0 && !picked.softBars)
{
    const Element& el = picked.items[0];
    if (el.screen >= 0 && el.sx == 0 && el.sy == 0 && el.sw == 256 && el.sh == 192) picked.edgeBars = el.screen;
}
```

6. Cores, numa função nova ao lado de `MergedNarrowBars` (`merged.h:1704`), com a mesma saída (192 cores por lado). O DS desenha fundo, botões, letras e marca de seleção em camadas separadas, e o FullDex guarda a camada de cada ponto: `ScreenImage::flags`, lido com `LayerClass` (`merged.h:31`). Mapa das camadas em seis menus: `fotos/camadas.png`. Modelo pronto: `cores()` em `borda4.py`. A regra:
   1. **Camadas de fora** (não são fundo): os sprites (`LAYER_OBJ`) e toda camada que, numa das 4 colunas de cada beirada, apareça entre dois trechos de uma mesma camada. É o caso dos botões e da marca vermelha.
   2. **Exceção:** se essa camada ocupar mais de um quarto da coluna 0 ou da coluna 255, é fundo (parte de baixo do cartão do Black).
   3. **Cor da linha:** a do último ponto da beirada, sem média, se ele for de uma camada de fundo.
   4. **Linha de grade na beirada** (lado direito da equipe do Black): considerar as linhas em que os 3 últimos pontos são da mesma camada de fundo. Se houver mais de 10 e, em mais da metade, o último ponto diferir do vizinho em mais de 30, usar o vizinho e só essas linhas.
   5. **Linhas sem cor:** se as linhas válidas acima e abaixo diferirem em menos de 48, passar de uma à outra aos poucos; senão, usar a de baixo. Sem vizinha de um lado, usar a do outro.
   6. **Fundo com desenho repetido** (quadriculado da equipe e do cartão do Black): em vez de uma cor por linha, continuar o desenho. Modelo pronto: `laterais()` em `borda7.py`. Para cada camada de fundo que toque uma beirada e tenha 4.000 pontos ou mais:
      - Achar a repetição P, de 8 em 8 pontos, de 8 a 64: a menor em que mais de 80% dos pontos com desenho (diferença para o vizinho acima de 4) sejam iguais, com folga de 6, aos que estão P pontos ao lado. Com desenho em menos de 1% da camada, ou sem P, fica a cor por linha.
      - Para cada linha e coluna do quadrado, juntar os pontos visíveis nas mesmas posições (de P em P, em pé e deitado), só dessa camada e das linhas que são dela, descontando a diferença de cor entre as linhas. Usar a mediana se 55% ou mais ficarem a até 12 dela; senão, só os pontos da própria linha. Isso tira os fios que ligam os quadros.
      - Pintar as laterais com a posição de cada ponto (`x mod P`, com x negativo à esquerda), para emendar com o desenho da tela.
      - A saída passa a ser uma imagem por lado (largura da lateral por 192), não 192 cores.
      - Nas seis cenas: 32 na equipe do Black, 8 no cartão, nenhuma nas outras quatro, que ficam iguais. Falta medir o custo por quadro e olhar um fundo que se mova.
7. Desenho: o mesmo de `DrawNarrowBars` (`gpucompose.h:745`) e do trecho `narrowBars` de `MergedCompose` (`merged.h:1848`), trocando só de onde vêm as cores. Os dois precisam ficar iguais. Sem suavizar entre as linhas.

**Segunda etapa:** as cenas de duas telas. As empilhadas mais estreitas (mochila do SoulSilver) usam a beirada do próprio recorte; as lado a lado (resumo, PC, cartão do SoulSilver), a mesma regra na primeira e na última linha, para cima e para baixo.

**Para repetir a simulação:** `ds.py ... -- --shot-layers --shot-raw` grava a imagem e o mapa de camadas; `python borda7.py` monta a comparação (usa `borda4.py`). As seis cenas estão na pasta `camadas`.

**No launcher:** `{ id: 'menu_fill', page: 'video', values: ['1', '0'] }` em `DS_OPTIONS`, só quando o jogo abrir pelo nosso programa (o original apagaria a chave ao gravar), e:

```ts
opt_menu_fill: ['Preencher as laterais dos menus', 'Fill the sides of menus', 'Rellenar los lados de los menús', 'メニューの左右を塗る'],
```

**Tamanho.** Pequeno a médio. **Risco:** baixo. O trecho acima não foi compilado. Olhar as transições: cenas que passam de `only` para outra podem piscar uma cor.

**Como testar.** Compilar pelo `scripts/fork.mjs`, repetir com `dsfork.py` as fotos dos problemas 1 a 3 com `menu_fill=1` e `=0`. Com 0, a imagem tem de ser idêntica à de hoje.

### Proposta 4: Pokétch e C-Gear num painel de canto

- **Tela:** painel pequeno no canto superior direito enquanto se anda. R3 passa por escondido, canto e tela inteira.
- **Chave:** `touch_panel` (`off`, `corner`).
- **Código:** copiar o painel do Dowsing Machine (`main.cpp:5464-5474`: escala 0,42, borda, já se toca) para a cena de mapa das três famílias; trocar `focus.manualFlip` por três estados em `14655`; prender a cruz ao painel no limite do cursor (`15558`), o que também resolve o problema 7.
- **Tamanho:** médio. **Risco:** cobrir o nome do lugar ou a equipe no canto (`party_hud`, `map_hud`).
- **Teste:** fotos do mapa nos três estados; tocar no botão do Pokétch pelo painel.

### Proposta 5: acertos do 3DS no launcher

1. **Página de controles do 3DS**, só para leitura, com ZL, R3, L3+L, L3+R e as teclas. Pequeno.
2. **Teclado que anda.** Sem controle ligado, abrir Ultra Sun/Ultra Moon com `dpad = "CirclePad"`. Foi testado e as setas andam. Com controle, manter `Dpad`, para não perder os atalhos da Montaria. Pequeno.
3. **Botões de batalha que funcionam.** Em Ultra Sun/Ultra Moon, trocar `battle_buttons` por "Batalha redesenhada" (sim/não), que cria ou apaga `usumfix_off.txt` na pasta do jogo. O efeito só foi lido no código; ver uma batalha antes.
4. **Tamanho dos botões:** aceitar 50, 60, 70, 80, 90, 100, 110, 125, 150, 175 e 200 (o complemento limita de 50 a 200). Pequeno.

### Proposta 6: opções que já existem e o launcher não mostra

São os ganhos mais baratos: uma linha em `DS_OPTIONS` ou `OPTIONS`, mais os textos.

| Opção do FullDex (DS) | Para que serve | Vale mostrar? |
|---|---|---|
| `zoom_level` | afastar a câmera | sim, proposta 2 |
| `both_versions` em Black/White/B2/W2 | encontrar os exclusivos da outra versão | sim, só mudar a lista de jogos |
| `small_screen_side`, `small_screen_place`, `small_screen_size` | posição e tamanho da tela menor na visão híbrida | sim, junto de `view=hybrid`; ainda não visto |
| `clock_shift` (0 a 9) | adiantar o relógio: hora real, +6, +12, +18 horas, +1, +2, +3 dias, +1, +2, +3 meses | sim, em Jogabilidade |
| `hud_layout`, `hud_pos`, `hud_map_pos`, `ui_size` | lugar e tamanho dos painéis de equipe e mapa | sim, se `party_hud` ou `map_hud` estiverem ligados |
| `cgear_start` | perguntar ou não pelo C-Gear ao abrir | talvez |
| `rewind_mb` | voltar no tempo | talvez; gasta memória |
| `battle_layout`, `gba_slot`, `select_combos`, `live_glass`, `display_pacing`, `pipeline`, `frame_ahead` | ajustes finos | não, confundem |
| `companion_*`, `nav_style`, `repel_prompt` | desligados de propósito pelo launcher | não |

| Opção do 3DS | Vale mostrar? |
|---|---|
| `retroachievements` | talvez |
| `frame_cap`, `power` | talvez, para notebook |
| `stretched`, `touch_controls`, `touch_opacity`, `state_thumbnails`, `skip_right_eye`, `shown_only` | não |

### Proposta 7: letras e golpes maiores no DS

Com o nosso FullDex: tira de golpes mais alta em `gen5strip.h` e no estilo Sun/Moon (`sm_buttons.h`), resumo com a tela mais importante maior que a outra, e a lista da Pokédex do Black na largura toda (`main.cpp:5508`). Chave `big_text` (0/1). Médio. Risco: cobrir a barra de vida.

### Proposta 8: o vídeo de "remaster" (reDS)

O vídeo aplica três filtros em sequência, em cada textura, e redesenha as letras à parte. Não mostra o código; o teste usa a minha interpretação.

| Ideia do vídeo | Onde vale | Situação |
|---|---|---|
| Três filtros | **3DS**: dentro da proposta 1 | testado no jogo, bom em ícones, setas e molduras |
| Três filtros | DS | testado só em fotos (`fotos/filtro/rua.png`, `equipe.png` e `luta.png`). Cenário melhora; letras pequenas perdem pedaços. Prioridade baixa, por decisão da pessoa |
| Câmera afastada | DS | proposta 2 |
| Letras em alta definição | 3DS na proposta 1; DS seria redesenhar as fontes | 3DS testado |
| Sombras, luz de contorno, modelos arredondados | DS | possível em tese, grande, para depois |

Se um dia for feito no DS, o lugar é `melonDS/src/GPU3D_WideGpu.cpp`: `DecodeTexture` (perto de `294`) e a montagem do atlas (`538-572`), com a leitura em `wide_gpu/wide_fsh.glsl:280`. Em 4x cada textura ocupa 16 vezes mais, e o atlas tem 2 milhões de pontos (`GPU3D_WideGpu.h:68`). Só vale com `wide_gpu=1`. Chave: `texture_remaster` (0 desligado, 1 cenário, 2 cenário e menus sem letras).

---

## 4. O programa original e o nosso FullDex

### O que hoje depende do programa original

| Arquivo | O que faz | No nosso FullDex |
|---|---|---|
| `electron/shim/battle.h` | procura bytes do programa e troca, na memória, as cores dos botões de batalha, a cor e o espaço das letras e o recorte da tira de Poké Bolas do Black/White | vira mudança de código: tabela `LookOf` em `sm_buttons.h`, letras em `sm_buttons_art.h`, recorte das bolas em `gen5strip.h` |
| `electron/shim/follower.h` | só GBA | sem mudança para DS |
| `electron/shim/sdl2.c` | menu de pausa, START, tela cheia | continua igual, mas precisa ser testado |

Compilado por nós, o programa tem bytes diferentes. O `battle.h` pode não achar o trecho e, então, não troca nada. **As cores precisam ir para o código antes, senão os botões voltam ao visual antigo.**

### O que muda ao abrir DS pelo nosso FullDex

Testado sem janela, com cópias: `Pokemon Fulldex Launcher.exe` aceita os mesmos argumentos, abre os mesmos estados salvos (Black no mapa e em batalha, SoulSilver na rua) e a tela de equipe do Black saiu **idêntica** à do original.

Passo a passo:
1. `electron/forks.cjs`: função nova `dsProgram(root)`, que devolve o caminho do nosso programa se ele existir. `wideProgram` só serve ao Game Boy.
2. `electron/launch.cjs`: ao montar o plano de um jogo de DS, trocar só o `executable` quando a opção estiver ligada. Os argumentos (`engineArgs`, `fulldexTables`) ficam iguais.
3. Opção nas Configurações, ao lado de "Game Boy em tela larga" (`electron/main.cjs:165` avisa se está disponível). Desligada, abre o original.
4. Passar o `battle.h` para o código do fork.
5. Testar em janela: controle, menu de pausa, Quick Resume, tela cheia e velocidade.

Regras do fork: `forks/README.md`. A primeira compilação é longa, e só o `main.cpp` leva cerca de 5 minutos e 2,5 GB de memória. O FullDex é GPL-3.0: se o programa for entregue a outras pessoas, o código tem de ir junto.

---

## 5. O que não foi verificado

- **Batalha no 3DS**, com e sem o complemento: não consegui chegar a uma nos testes.
- **X, Y, Omega Ruby e Alpha Sapphire:** nenhum está montado, e abrir pela primeira vez mexe na ROM. Tudo sobre eles vem de leitura.
- **Diamond, Pearl, Black 2, White 2 e HeartGold:** só lidos no código. Vi Black, Platinum e SoulSilver.
- **PC de Pokémon** nos jogos de DS e as visões híbrida e lado a lado.
- **Nosso FullDex com DS em janela:** só sem janela.
- **Proposta 1** fora do altar, do menu do X, da equipe e do resumo do Ultra Moon. Velocidade medida uma vez só.
- **Proposta 3:** o trecho de código não foi compilado.
- **Toque e ponteiro no 3DS.**
