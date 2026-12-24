# Guia de assets — Pokémon Collection Launcher

> Como organizar, nomear e validar as artes do acervo. Artes oficiais são material com direitos autorais — use apenas arquivos que você possui ou tem direito de usar no seu acervo pessoal. **Nada de `Assets/`, `public/assets/`, `saves/` ou ROMs sobe para o Git** (ver `.gitignore`); o repositório público carrega apenas placeholders gerados.
>
> **Índice completo — cada arquivo, seu destino e seu uso no código:** [`ASSETS_MAP.md`](ASSETS_MAP.md).

## Pastas

- `Assets/` — acervo original do autor (fonte). **Só contém arquivos mapeados em `scripts/sync-assets.mjs`** (inventário abaixo). Quando um arquivo da raiz entra no fluxo `_incoming` → `_standard`, ele sai da raiz.
- `Assets/_incoming/` — caixa de entrada: coloque aqui os arquivos novos a integrar. **Esvazie após a integração** (18/10: acordado com o autor) — o que já está reproduzido em `_standard/` não precisa mais do bruto.
- `Assets/_enhanced/` — saída do enhance por IA (rembg/Real-ESRGAN), gerada por `npm run assets:enhance` (gitignored; cache em `enhance-manifest.json`). Intermediários podem ser apagados após o `standardize` — o manifesto é quem vale como cache.
- `Assets/_standard/` — saída padronizada local (gerada por `npm run assets:standardize`, gitignored).
- `Assets/_needs-attention/` — arquivos que precisam de recorte de fundo antes de entrar.
- `public/assets/` — saída gerada por `npm run assets:sync` (não editar à mão; órfãos são removidos; **gitignored**).
- `tools/realesrgan/` — binário do Real-ESRGAN (baixado uma vez, gitignored).

## Padrão profissional (o que o `assets:standardize` garante)

| Tipo | Destino | Formato | Tamanho | Fundo |
| :--- | :--- | :--- | :--- | :--- |
| Logo de versão | `<jogo>-logo.png` | PNG, transparente | largura **1000px** (altura proporcional) | transparente obrigatório |
| Mascote | `<nome>.png` | PNG, transparente | altura **800px** (largura proporcional) | transparente obrigatório |
| Treinador (Start) | `trainer-<nome>.png` | PNG, transparente | altura **700px** (largura proporcional) | transparente obrigatório |
| Fundo de região | `bg-<regiao>.jpg` | JPG qualidade 82 | **1920×1080 cover** (corta excesso) | foto/ilustração cheia |

Por que isso resolve sua dor (dimensões/aspectos misturados):
1. **Entrada bagunçada, saída uniforme** — o script normaliza tudo para o quadro acima, então o CSS nunca precisa de exceção por jogo.
2. **JPG com fundo ≠ PNG** — logos/mascotes com fundo chapado vão para `_needs-attention/`; o guia pede JPG só para fundo. Fundos são os únicos JPG.
3. **Upscale por IA (não esticamento burro)** — fontes menores que o alvo passam pelo **Real-ESRGAN** (`realesrgan-x4plus`, x4) no `assets:enhance` antes do resize final; o `standardize` continua sem esticar nada (só reduz).
4. **Placeholder com cara profissional** — enquanto o asset oficial não entra, o launcher gera um placeholder vetorial (título + paleta da região) em vez de quebrar ou mostrar caixa vazia.

## Etapa de enhance por IA (`npm run assets:enhance`)

Implementa `Remoção de fundo e Upscaling.md` de forma automática e idempotente:

| Etapa | Ferramenta | Quando aplica |
| :--- | :--- | :--- |
| Remoção de fundo | **rembg** (modelo `isnet-general-use`) | logo/mascote/treinador **sem transparência real** (alfa mínimo ≥ 250). Fundos (`bg-*`) nunca passam por aqui. |
| Upscale | **Real-ESRGAN** x4 (ncnn + Vulkan, GPU) | fonte abaixo do alvo (logo < 1000px, mascote < 800px altura, treinador < 700px altura). Depois reduz com LANCZOS para o alvo exato. |

- Requisitos: **Python 3** + `pip install "rembg[cpu]"` (1º uso baixa ~176MB de modelo) + binário em `tools/realesrgan/` (release v0.2.5.0, zip Windows).
- **Cache por SHA-256** em `Assets/_enhanced/enhance-manifest.json`: reprocessa só arquivos novos/alterados; `--force` zera; `--matting` liga alpha matting (bordas mais suaves, mais lento).
- **`skip` (fornecido pelo autor)**: entrada com `"skip": true` no manifesto faz o enhance ignorar o arquivo e o `standardize` usar o original — para artes que o autor prefere tal qual (ex.: Eevee e Pikachu Let's Go).
- PNGs em modo paleta ('P') são convertidos para RGBA antes do upscale (sem isso o Real-ESRGAN queimava preto/branco no lugar da transparência — bug corrigido em 18/10).
- Saída em `Assets/_enhanced/<nome>.png` (sempre PNG para preservar alfa); o `standardize` prefere `_enhanced/` sobre `_incoming/` automaticamente.
- Comando único do pipeline completo: **`npm run assets:process`** (enhance → standardize → sync).

## Convenções de nome (destinos em `public/assets/`)

- Logos: `<jogo>-logo.(png|webp)` — ex.: `gold-logo.png`, `crystal-logo.png`, `ruby-logo.png`.
- Mascotes: `<nome>.png` em minúsculas com `-` — ex.: `ho-oh.png`, `lugia.png`, `groudon.png`.
- Fundos: `bg-<regiao>.jpg` — ex.: o mapa atual cobre os 22 grupos; só adicione se for trocar um fundo.

## Formatos e tamanhos sugeridos

- Logos: PNG ou WebP com fundo transparente, largura ~800–1200px.
- Mascotes: PNG com fundo transparente, altura ~600–900px (o palco centraliza).
- Fundos: JPG 1920×1080 (o `Scenery` usa `slice`, então sangue de ~80px nas bordas é bom).

## Fluxo de integração

1. Rode `npm run assets:audit` e anote o que falta.
2. Jogue os arquivos brutos em `Assets/_incoming/` (qualquer nome, qualquer tamanho — inclusive JPG com fundo).
3. Rode **`npm run assets:process`** (ou passo a passo: `assets:enhance` → `assets:standardize` → `assets:sync`).
   - `assets:enhance` (Python + GPU): remove fundo com rembg quando necessário e upscale com Real-ESRGAN nas fontes pequenas; fundos `bg-*` são pulados.
   - `assets:standardize` (sharp): converte para `Assets/_standard/` no padrão acima, **preferindo a versão aprimorada de `_enhanced/`**.
   - Sem transparência após enhance → arquivo cai em `_needs-attention/` (recorte manual no Photopea/GIMP).
4. Me avise — eu mapeio em `scripts/sync-assets.mjs` + `src/domain/art.ts` e amplio `art.test.ts`.
5. Valido com `npm test`, `npm run test:e2e` e `npm run build`.

## Tratando JPG com fundo (caso mais comum)

- **Logos/mascotes:** agora o `assets:enhance` remove o fundo sozinho (rembg). Só recaia em `_needs-attention/` se o recorte automático ficar ruim — aí trate manualmente (Photopea → `Select > Magic Cut`) e jogue o PNG em `_incoming/`.
- **Fundos:** prefixe com `bg-` (ex.: `bg-johto.jpg`) para o pipeline tratar como fundo (cover-crop 1920×1080, sem rembg).
- **WebP de logos:** o pipeline converte para PNG no padrão; prefira PNG final para transparência garantida no Electron antigo.

## Lacunas atuais (auditoria 18/10/2026 — madrugada+)

- **Logos: 39/39 ✓ | Mascotes: 39/39 ✓ — catálogo 100% coberto.** `public/assets/` com 102 arquivos.
- Enhance sob demanda do autor (6 artes revisadas: Charizard Red, Venusaur Green, Pikachu Yellow, Ho-Oh Gold, Suicune Crystal, Necrozma-Lunala Ultra Moon); Eevee e Pikachu Let's Go marcados como `skip` (originais fornecidos).

## Inventário da raiz `Assets/` (tudo mapeado no `scripts/sync-assets.mjs`)

| Arquivos da raiz | Alvo em `public/assets/` |
| :--- | :--- |
| `Logo do Dev.png`, `Pokemon Logo.png`, `Em comemoração aos 30 anos da franquia.png`, `Red.png` | abertura/start |
| `Red Version.png`, `Blue Version.png`, `Yellow Version.png` | logos RGBY (Green Version vem de `_standard/` após enhance) |
| `Blastoise.png` | mascote Blue |
| `Diamond_logo.png`, `Pearl_logo.png`, `Pok%3Fmon_Brilliant_Diamond.png`, `Shining_Pearl_logo.png` | logos Sinnoh |
| `Pok%3Fmon_Black_Version_logo_English.webp`, `Pokémon_White_Version_logo_English.webp`, `black-2-logo-large.png`, `white-2-logo-large.png` | logos Unova |
| `Pokemon_X_Logo.png`, `pokemon-y.png`, `logo-pokemon-sword.png`, `Pokemon Shield.png` | logos Kalos/Galar |
| `Pok%3Fmon_Sun_logo.webp`, `Pokémon_Moon_logo.webp` | logos Sun/Moon (Ultra Sun/Moon vêm de `_standard/`) |
| `Pok27s_Go_Pikachu%21_logo_English.webp`, `Pok27s_Go_Eevee%21_logo_English.webp`, `Pok%3Fmon_Legends_Arceus_logo_English.webp` | logos Let's Go / Arceus |
| `Scarlet_logo.png`, `Violet_logo.png` | logos Paldea |
| `G, S, C, SS e HG.jpg`, `R, S, E, OR e AS.jpg`, `D, P, Pt, BD e SP.jpg`, `B, W, B2, W2.jpg`, `X, Y e ZA.jpg`, `S, M, US e UM.jpg`, `Sword e Shield.jpg`, `Scarlet e Violet.jpg`, `Arceus.jpg` | fundos 1920×1080 por região |

Todos os demais mascotes e logos de versão (leva de 18/10 + Kanto enhanceado) vivem apenas em `_standard/` — a raiz não acumula duplicata do que já passou pelo pipeline.

## Uso no código — cada asset e qual arquivo o consome

| Asset em `public/assets/` | Origem em `Assets/_standard/` | Código que consome | Onde aparece |
| :-- | :-- | :-- | :-- |
| `developer.png` | `itens-menu/developer-logo.png` | `src/components/IntroScreens.tsx` | Abertura — passo "developer" |
| `pokemon-logo.png` | `itens-menu/pokemon-logo.png` | `src/components/IntroScreens.tsx` (disclaimer) + `src/components/StartScreen.tsx` (`.start-logo`) | Abertura disclaimer + tela Start |
| `anniversary.png` | `itens-menu/anniversary.png` | `src/components/IntroScreens.tsx` | Abertura — passo "anniversary" |
| `start-red.png` | `trainers/red.png` | `src/domain/trainers.ts` → `src/components/StartScreen.tsx` | Carrossel Start — Red (Gen 1) |

**Logos por jogo** — todos lidos em `src/domain/art.ts` (`logoByGame`) e renderizados em `src/components/LibraryScreen.tsx` (`.stage-logo`) via `gameArt(id).logo`:

| Asset | Jogo(s) | Código |
| :-- | :-- | :-- |
| `red-version-logo.png` | Red | `src/domain/art.ts` → `LibraryScreen.tsx` |
| `green-version-logo.png` | Green | idem |
| `blue-version-logo.png` | Blue | idem |
| `yellow-version-logo.png` | Yellow | idem |
| `gold-logo.png` | Gold | idem |
| `silver-logo.png` | Silver | idem |
| `crystal-logo.png` | Crystal | idem |
| `ruby-logo.png` | Ruby | idem |
| `sapphire-logo.png` | Sapphire | idem |
| `firered-logo.png` | FireRed | idem |
| `leafgreen-logo.png` | LeafGreen | idem |
| `emerald-logo.png` | Emerald | idem |
| `diamond-logo.png` | Diamond | idem |
| `pearl-logo.png` | Pearl | idem |
| `platinum-logo.png` | Platinum | idem |
| `heartgold-logo.png` | HeartGold | idem |
| `soulsilver-logo.png` | SoulSilver | idem |
| `brilliant-diamond-logo.png` | Brilliant Diamond | idem |
| `shining-pearl-logo.png` | Shining Pearl | idem |
| `black-logo.webp` | Black | idem |
| `white-logo.webp` | White | idem |
| `black2-logo.png` | Black 2 | idem |
| `white2-logo.png` | White 2 | idem |
| `x-logo.png` | X | idem |
| `y-logo.png` | Y | idem |
| `omega-ruby-logo.png` | Omega Ruby | idem |
| `alpha-sapphire-logo.png` | Alpha Sapphire | idem |
| `sword-logo.png` | Sword | idem |
| `shield-logo.png` | Shield | idem |
| `sun-logo.webp` | Sun | idem |
| `moon-logo.webp` | Moon | idem |
| `ultra-sun-logo.png` | Ultra Sun | idem |
| `ultra-moon-logo.png` | Ultra Moon | idem |
| `lets-go-pikachu-logo.webp` | Let's Go Pikachu | idem |
| `lets-go-eevee-logo.webp` | Let's Go Eevee | idem |
| `legends-arceus-logo.webp` | Legends Arceus | idem |
| `scarlet-logo.png` | Scarlet | idem |
| `violet-logo.png` | Violet | idem |
| `legends-za-logo.png` | Legends Z-A | idem |

**Mascotes por jogo** — todos lidos em `src/domain/art.ts` (`mascotByGame`) e renderizados em `src/components/LibraryScreen.tsx` (`<MascotMark />`) e `src/components/Scenery.tsx` via `gameArt(id).mascot`:

| Asset | Jogo(s) | Código |
| :-- | :-- | :-- |
| `charizard.png` | Red | `src/domain/art.ts` → `LibraryScreen.tsx` / `Scenery.tsx` |
| `venusaur.png` | Green | idem |
| `blastoise.png` | Blue | idem |
| `pikachu.png` | Yellow | idem |
| `ho-oh.png` | Gold | idem |
| `lugia.png` | Silver | idem |
| `suicune.png` | Crystal | idem |
| `groudon.png` | Ruby | idem |
| `kyogre.png` | Sapphire | idem |
| `rayquaza.png` | Emerald | idem |
| `charizard-firered.png` | FireRed | idem |
| `venusaur-leafgreen.png` | LeafGreen | idem |
| `dialga.png` | Diamond | idem |
| `palkia.png` | Pearl | idem |
| `giratina.png` | Platinum | idem |
| `ho-oh-hg.png` | HeartGold | idem |
| `lugia-ss.png` | SoulSilver | idem |
| `dialga-bd.png` | Brilliant Diamond | idem |
| `palkia-sp.png` | Shining Pearl | idem |
| `reshiram.png` | Black | idem |
| `zekrom.png` | White | idem |
| `kyurem-black.png` | Black 2 | idem |
| `kyurem-white.png` | White 2 | idem |
| `xerneas.png` | X | idem |
| `yveltal.png` | Y | idem |
| `groudon-primal.png` | Omega Ruby | idem |
| `kyogre-primal.png` | Alpha Sapphire | idem |
| `zacian.png` | Sword | idem |
| `zamazenta.png` | Shield | idem |
| `solgaleo.png` | Sun | idem |
| `lunala.png` | Moon | idem |
| `necrozma-sun.png` | Ultra Sun | idem |
| `necrozma-moon.png` | Ultra Moon | idem |
| `pikachu-letsgo.png` | Let's Go Pikachu | idem |
| `eevee.png` | Let's Go Eevee | idem |
| `arceus.png` | Legends Arceus | idem |
| `koraidon.png` | Scarlet | idem |
| `miraidon.png` | Violet | idem |
| `zygarde.png` | Legends Z-A | idem |

**Treinadores do Start (carrossel)** — lidos em `src/domain/trainers.ts` (`starterTrainers[].art`) e renderizados em `src/components/StartScreen.tsx`:

| Asset | Treinador | Geração | Código |
| :-- | :-- | :-- | :-- |
| `start-red.png` | Red | 1 | `src/domain/trainers.ts` → `StartScreen.tsx` |
| `trainer-gold.png` | Gold | 2 | idem |
| `trainer-brendan.png` | Brendan | 3 | idem |
| `trainer-lucas.png` | Lucas | 4 | idem |
| `trainer-hilbert.png` | Hilbert | 5 | idem |
| `trainer-calem.png` | Calem | 6 | idem |
| `trainer-elio.png` | Elio | 7 | idem |
| `trainer-victor.png` | Victor | 8 | idem |
| `trainer-florian.png` | Florian | 9 | idem |

**Fundos por região** — lidos em `src/domain/art.ts` (`backgroundByGame` via `backgroundByGroup`) e renderizados em `src/components/Scenery.tsx` via `gameArt(id).background`:

| Asset | Grupo/Região | Código |
| :-- | :-- | :-- |
| `bg-kanto-rgb-frlg.jpg` | Kanto (RGB/FRLG) | `src/domain/art.ts` → `Scenery.tsx` |
| `bg-kanto-lgpe.jpg` | Kanto (Let's Go) | idem |
| `bg-johto.jpg` | Johto | idem |
| `bg-hoenn.jpg` | Hoenn | idem |
| `bg-sinnoh.jpg` | Sinnoh | idem |
| `bg-unova.jpg` | Unova | idem |
| `bg-kalos.jpg` | Kalos | idem |
| `bg-kalos-za.jpg` | Kalos (ZA) | idem |
| `bg-alola.jpg` | Alola | idem |
| `bg-galar.jpg` | Galar | idem |
| `bg-hisui.jpg` | Hisui | idem |
| `bg-paldea.jpg` | Paldea | idem |

## GitHub sem risco (importante — leia)

- **Nunca commite:** `Assets/`, `public/assets/`, `saves/`, ROMs, BIOS, keys, saves (`.sav`), builds com emulador embutido. O `.gitignore` já cobre tudo isso.
- **Repositório público = código + placeholders.** Quem clona recebe o launcher funcional com arte vetorial própria + instruções para apontar o próprio acervo local. Isso segue o mesmo modelo dos projetos de recompilação (código original, sem conteúdo da Nintendo).
- **Créditos obrigatórios:** Pokémon © Nintendo / Creatures / GAME FREAK / The Pokémon Company. O disclaimer de fã na abertura deve permanecer e o `README` deve dizer que o usuário precisa possuir os jogos.
- Se receber DMCA/takedown mesmo assim: remova o arquivo apontado, registre no `PLANEJAMENTO.md` e siga — não conteste sem advogado.
- Alternativa segura para arte 100% livre: gerar placeholders/fundos autorais (o `Scenery` vetorial já faz isso) ou comissionar arte original inspirada, sem copiar assets oficiais.
