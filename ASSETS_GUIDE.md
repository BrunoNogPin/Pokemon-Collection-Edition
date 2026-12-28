# Guia de artes — Pokémon Collection Launcher

> As artes oficiais têm direitos autorais. Elas estão no repositório **privado** por decisão do autor (24/12/2026): ele não pode ser tornado público com elas.

## Caminho de uma arte

```
Assets/_incoming/  →  assets:enhance  →  Assets/_enhanced/  →  assets:standardize  →  Assets/_standard/  →  assets:sync  →  public/assets/
```

- `Assets/_incoming/` — entrada dos arquivos novos. Esvaziar depois de integrar.
- `Assets/_enhanced/` — intermediários do enhance; podem ser apagados. O `enhance-manifest.json` fica: é o cache.
- `Assets/_needs-attention/` — JPG sem transparência que precisa de recorte à mão (Photopea, GIMP) e volta para `_incoming/` em PNG.
- `Assets/_standard/` — **os originais do projeto**, em `logo/`, `mascote/`, `trainers/`, `background/`, `itens-menu/`, `mapa/`, `icones-home/` (com as Gigantamax, `<número>-gmax.webp`), `voando/` (os que planam no mapa), `musicas/` e `icones-itens/`.
- `Assets/_standard/refinado/` — logos e Pokémon de capa com o acabamento comum, feitos de `_standard/` por `node scripts/refine-assets.mjs [nome…]`: mesma
  nitidez, recorte sem franja branca nem serrilhado e letras de versão iguais em Red, Green e Blue. O sync usa estes quando existem.
- `public/assets/` — gerada (fora do Git). Não editar à mão: o que não está na lista do sync é apagado.

`npm run assets:process` faz as três etapas. O sync roda sozinho em `npm run dev`, `npm run build` e `npm start`, e só refaz as artes que mudaram
(para refazer todas, apague `public/assets/`).

## Onde cada arte é ligada ao código

| Arquivo | O que define |
| :-- | :-- |
| `scripts/sync-assets.mjs` | Origem em `_standard/` → nome em `public/assets/` (a lista completa) |
| `src/domain/art.ts` | Logo e Pokémon de cada jogo; fundo de cada grupo de lançamento |
| `src/domain/trainers.ts` | Protagonistas da tela de Start |
| `src/components/IntroScreens.tsx` | Abertura e logo da tela de Start |

`npm test` confere se todos os jogos têm logo, Pokémon e fundo, e se os arquivos existem.

## Padrão

| Tipo | Formato | Tamanho | Nome em `public/assets/` |
| :-- | :-- | :-- | :-- |
| Logo | PNG ou WebP transparente | largura 1000 px | `<jogo>-logo.webp` |
| Pokémon de capa | PNG transparente | altura 800 px | `<nome>.webp` |
| Treinador | PNG transparente | altura 700 px | `trainer-<nome>.webp` |
| Fundo | JPG qualidade 82 | 1920 × 1080, cortando o excesso | `bg-<região>.webp` |
| Mapa-múndi | WebP | 4576 × 2574 | `mapa-mundo.webp` e `mapa-sombra-<região>.webp` |

O `standardize` só reduz; quem amplia é o enhance. O sync corta a sobra transparente de Pokémon e treinadores e converte tudo para WebP.

## Receitas

- **Trocar o ícone de um Pokémon:** ponha o arquivo novo em `Assets/_standard/icones-home/<número>.webp` e `icones-home/shiny/<número>.webp` (256 × 256, fundo transparente, desenho apoiado embaixo) e rode `npm run assets:sync`.
  Os comuns são os do menu do Pokémon HOME (HylianEternal/HOMESprites, 128 px), ampliados pelo Real-ESRGAN (`realesrgan-x4plus-anime`). O HOME não tem os
  brilhantes nesse estilo: são os comuns recoloridos com as cores dos brilhantes oficiais, e 15 foram acertados à mão.
- **Forma de um Pokémon:** `icones-home/<número>-<forma>.webp` e a mesma em `shiny/`, com a forma na numeração da PKHeX (`f` é a fêmea de Unfezant, Frillish,
  Jellicent e Pyroar), e o número acrescentado em `src/domain/formIcons.json`. Um teste confere se a lista e os arquivos batem. O HOMESprites numera algumas
  espécies de outro jeito (Raichu, Kyurem, Meowstic, Arceus, Genesect, Vivillon, Minior, Tatsugiri): confira pela figura, não pelo número.
- **Ícone de item:** `node scripts/pixel-icons.mjs <entrada> Assets/_standard/icones-itens 32` e `npm run assets:sync`.
- **Trocar uma arte:** substitua o arquivo em `Assets/_standard/` pelo novo, já no padrão, com o mesmo nome, e rode `node scripts/refine-assets.mjs <nome>`
  (só logo e Pokémon) e `npm run assets:sync`.
- **Arte nova:** ponha em `_incoming/` (fundos com `bg-` no início do nome), rode `npm run assets:process`, acrescente a linha em
  `sync-assets.mjs` e a entrada em `art.ts` ou `trainers.ts`, e rode `npm test`.
- **Usar o arquivo como veio, sem IA:** entrada `"skip": true` com o SHA-256 dele em `enhance-manifest.json` (hoje: Eevee e Pikachu de Let's Go, a pedido do autor).
- **Mapa-múndi:** troque `mapa/mundo.webp`, rode `node scripts/build-map-shades.mjs` e `npm run assets:sync`. Se a costa mudou, refaça o contorno em `src/domain/worldLand.ts`. Os lugares ficam em `src/domain/places.ts`.
- **Charizard, Venusaur, Ho-Oh, Lugia e Suicune** foram repintados em 26/12/2026 no acabamento do Blastoise, a pedido do autor: mesma pose e mesmo traço.

## Enhance por IA (`npm run assets:enhance`)

- Remove o fundo com **rembg** (`isnet-general-use`) só de logo, Pokémon ou treinador sem transparência, e amplia com **Real-ESRGAN** (x4, GPU) só o que é
  menor que o padrão. Fundos `bg-*` não passam por nenhum dos dois.
- Precisa de Python 3, `pip install "rembg[cpu]"` (baixa cerca de 176 MB no primeiro uso) e do Real-ESRGAN v0.2.5.0 em `tools/realesrgan/`.
- O cache é pelo SHA-256 do arquivo: `--force` refaz tudo; `--matting` deixa as bordas mais suaves, e é mais lento.
