# Mapa de assets — Pokémon Collection Launcher

> **O que é**: índice mestre dos assets — cada arquivo, onde é gerado e onde é consumido no código.
> **Fontes da verdade** (atualize este mapa quando mexer nelas): `scripts/sync-assets.mjs` (origem → destino), `src/domain/art.ts` (jogo → logo/mascote/fundo), `src/domain/trainers.ts` (carrossel do Start), `src/components/IntroScreens.tsx` (abertura).
> **Última atualização**: 18/10/2026 · 102 arquivos em `public/assets/`.

## Fluxo (pipeline)

```
Assets/  (raiz — só arquivos mapeados no sync; inventário deste mapa)
   │
   │  arquivos novos/brutos ──► Assets/_incoming/
   ▼                                    │
scripts/sync-assets.mjs                 ▼ npm run assets:enhance   (rembg + Real-ESRGAN; cache no manifesto)
   ▲                          Assets/_enhanced/  (intermediário; pode ser esvaziado)
   │                                    │
   │                          npm run assets:standardize (sharp; padrão: logo 1000px · mascote 800h · treinador 700h · fundo 1920×1080)
   │                                    ▼
   │                          Assets/_standard/  (saída padronizada — 66 arquivos)
   │                                    │
   └────────────────────────────────────┘
                    ▼ npm run assets:sync  (cópia + remoção de órfãos)
             public/assets/  (102 arquivos — NUNCA editar à mão; gitignored)
                    ▼
             código (art.ts / trainers.ts / telas)
```

Comando único do pipeline: **`npm run assets:process`** (enhance → standardize → sync). `npm run dev` e `npm run build` rodam o sync automaticamente.

## Receitas rápidas

| Quero... | Passos |
| :-- | :-- |
| Trocar uma arte que **já existe** | Substitua o arquivo na origem indicada neste mapa (raiz ou `_incoming/` com o **mesmo nome**) → `npm run assets:process` |
| Adicionar arte **nova** | Jogue em `Assets/_incoming/` → `npm run assets:process` → adicione linha no `sync-assets.mjs` + entrada no `art.ts` → atualize este mapa |
| Usar um arquivo **sem passar por IA** | Crie a entrada `"skip": true` no `Assets/_enhanced/enhance-manifest.json` (sha256 do arquivo) — ex.: Eevee e Pikachu Let's Go |
| Limpar depois da integração | Apague o bruto do `_incoming/` e os intermediários do `_enhanced/` (o manifesto fica) |

## 1. Abertura e Start (fora do catálogo)

| Arquivo em `public/assets/` | Origem | Consumidor no código |
| :-- | :-- | :-- |
| `developer.png` | raiz `Logo do Dev.png` | `IntroScreens.tsx` — passo "developer" |
| `anniversary.png` | raiz `Em comemoração aos 30 anos da franquia.png` | `IntroScreens.tsx` — passo "anniversary" |
| `pokemon-logo.png` | raiz `Pokemon Logo.png` | `IntroScreens.tsx` (disclaimer) + `StartScreen.tsx` (`.start-logo`) |
| `start-red.png` | raiz `Red.png` | `trainers.ts` → carrossel (Red, Gen 1) |

## 2. Catálogo por jogo — logos e mascotes (39 versões)

> `raiz` = cópia direta de `Assets/` · `_standard` = veio pelo pipeline (bruto original entre parênteses; o bruto foi apagado após a integração).

### Gerações 1–3

| Jogo (id) | Logo → `public/assets/` | Origem do logo | Mascote → `public/assets/` | Origem do mascote |
| :-- | :-- | :-- | :-- | :-- |
| `red` | `red-version-logo.png` | raiz `Red Version.png` | `charizard.png` | `_standard` ← `Charizard.png` (já no padrão) |
| `green` | `green-version-logo.png` | `_standard` ← `Green Version.png` (esrgan 1000×503) | `venusaur.png` | `_standard` ← `Venusaur.png` (esrgan 1012×800) |
| `blue` | `blue-version-logo.png` | raiz `Blue Version.png` | `blastoise.png` | raiz `Blastoise.png` |
| `yellow` | `yellow-version-logo.png` | raiz `Yellow Version.png` | `pikachu.png` | `_standard` ← `Pikachu.png` (esrgan 851×800) |
| `gold` | `gold-logo.png` | `_standard` ← `PokemonGoldLogo.webp` | `ho-oh.png` | `_standard` ← `ho oh.png` (já no padrão) |
| `silver` | `silver-logo.png` | `_standard` ← `SilverLogo.webp` | `lugia.png` | `_standard` ← `lugia.png` |
| `crystal` | `crystal-logo.png` | `_standard` ← `Pokemon_-_Crystal_Version_logo.webp` | `suicune.png` | `_standard` ← `suicune.png` **novo** (rembg+esrgan 800×800) |
| `firered` | `firered-logo.png` | `_standard` ← `Pokemon_firered.webp` | `charizard-firered.png` | `_standard` ← `charizard firered.png` |
| `leafgreen` | `leafgreen-logo.png` | `_standard` ← `Pokemon_LeafGreen.webp` | `venusaur-leafgreen.png` | `_standard` ← `venusaur leafgreen.png` |
| `emerald` | `emerald-logo.png` | `_standard` ← `Pok%3FmonEmerald.webp` | `rayquaza.png` | `_standard` ← `Rayquaza.webp` |
| `ruby` | `ruby-logo.png` | `_standard` ← `Pokemon_Ruby.webp` | `groudon.png` | `_standard` ← `groudon.png` |
| `sapphire` | `sapphire-logo.png` | `_standard` ← `Pokemon_-_Sapphire_Version_logo.webp` | `kyogre.png` | `_standard` ← `kyogre.png` |

### Gerações 4–6

| Jogo (id) | Logo → `public/assets/` | Origem do logo | Mascote → `public/assets/` | Origem do mascote |
| :-- | :-- | :-- | :-- | :-- |
| `diamond` | `diamond-logo.png` | raiz `Diamond_logo.png` | `dialga.png` | `_standard` ← `dialga.png` (esrgan; **Diamond 2006**) |
| `pearl` | `pearl-logo.png` | raiz `Pearl_logo.png` | `palkia.png` | `_standard` ← `palkia.png` |
| `platinum` | `platinum-logo.png` | `_standard` ← `Pokemon_Platinum.webp` | `giratina.png` | `_standard` ← `giratina.png` |
| `heartgold` | `heartgold-logo.png` | `_standard` ← `Pokemon-heart-gold-logo.webp` | `ho-oh-hg.png` | `_standard` ← `Ho Oh HG.webp` |
| `soulsilver` | `soulsilver-logo.png` | `_standard` ← `Hgss_logo_ss_us.webp` | `lugia-ss.png` | `_standard` ← `Lugia SS.webp` |
| `brilliant-diamond` | `brilliant-diamond-logo.png` | raiz `Pok%3Fmon_Brilliant_Diamond.png` | `dialga-bd.png` | `_standard` ← `dialga BD.png` (**BDSP**) |
| `shining-pearl` | `shining-pearl-logo.png` | raiz `Shining_Pearl_logo.png` | `palkia-sp.png` | `_standard` ← `palkia sp.png` |
| `black` | `black-logo.webp` | raiz `Pok%3Fmon_Black_Version_logo_English.webp` | `reshiram.png` | `_standard` ← `reshiram.png` |
| `white` | `white-logo.webp` | raiz `Pokémon_White_Version_logo_English.webp` | `zekrom.png` | `_standard` ← `zekrom.png` |
| `black2` | `black2-logo.png` | raiz `black-2-logo-large.png` | `kyurem-black.png` | `_standard` ← `kyurem black.png` |
| `white2` | `white2-logo.png` | raiz `white-2-logo-large.png` | `kyurem-white.png` | `_standard` ← `kyurem white.png` |
| `x` | `x-logo.png` | raiz `Pokemon_X_Logo.png` | `xerneas.png` | `_standard` ← `xerneas.png` |
| `y` | `y-logo.png` | raiz `pokemon-y.png` | `yveltal.png` | `_standard` ← `yveltal.png` |
| `omega-ruby` | `omega-ruby-logo.png` | `_standard` ← `Pokemon_Omega_Ruby.webp` | `groudon-primal.png` | `_standard` ← `Groudon_Primal.webp` |
| `alpha-sapphire` | `alpha-sapphire-logo.png` | `_standard` ← `Pokemon_Alpha_Sapphire.webp` | `kyogre-primal.png` | `_standard` ← `Kyogre_Primal.webp` |

### Gerações 7–9 (3DS/Switch)

| Jogo (id) | Logo → `public/assets/` | Origem do logo | Mascote → `public/assets/` | Origem do mascote |
| :-- | :-- | :-- | :-- | :-- |
| `sword` | `sword-logo.png` | raiz `logo-pokemon-sword.png` | `zacian.png` | `_standard` ← `Zacian.png` |
| `shield` | `shield-logo.png` | raiz `Pokemon Shield.png` | `zamazenta.png` | `_standard` ← `zamazenta.png` |
| `sun` | `sun-logo.webp` | raiz `Pok%3Fmon_Sun_logo.webp` | `solgaleo.png` | `_standard` ← `solgaleo.png` |
| `moon` | `moon-logo.webp` | raiz `Pokémon_Moon_logo.webp` | `lunala.png` | `_standard` ← `lunala.png` |
| `ultra-sun` | `ultra-sun-logo.png` | `_standard` ← `Pokemon_Ultra_Sun.webp` **novo** (esrgan 1000×515) | `necrozma-sun.png` | `_standard` ← `necrozma sun.png` |
| `ultra-moon` | `ultra-moon-logo.png` | `_standard` ← `Pokemon_Ultra_Moon.webp` **novo** (esrgan 1000×468) | `necrozma-moon.png` | `_standard` ← `necrozma-moon.png` (esrgan 1065×800) |
| `lets-go-pikachu` | `lets-go-pikachu-logo.webp` | raiz `Pok27s_Go_Pikachu%21_logo_English.webp` | `pikachu-letsgo.png` | `_standard` ← `pikachu-letsgo.png` — **skip** (original do autor) |
| `lets-go-eevee` | `lets-go-eevee-logo.webp` | raiz `Pok27s_Go_Eevee%21_logo_English.webp` | `eevee.png` | `_standard` ← `eevee.png` — **skip** (original do autor) |
| `legends-arceus` | `legends-arceus-logo.webp` | raiz `Pok%3Fmon_Legends_Arceus_logo_English.webp` | `arceus.png` | `_standard` ← `pokemon_arceus.png` |
| `scarlet` | `scarlet-logo.png` | raiz `Scarlet_logo.png` | `koraidon.png` | `_standard` ← `Koraidon.webp` |
| `violet` | `violet-logo.png` | raiz `Violet_logo.png` | `miraidon.png` | `_standard` ← `miraidon.png` |
| `legends-za` | `legends-za-logo.png` | `_standard` ← `Pokemon_Legends_Z-A.webp` | `zygarde.png` | `_standard` ← `zygarde.png` |

## 3. Fundos por grupo (22 grupos)

| Arquivo | Grupos que usam | Origem | Consumidor |
| :-- | :-- | :-- | :-- |
| `bg-kanto-rgb-frlg.jpg` | `rel-red-green-blue`, `rel-yellow`, `rel-firered-leafgreen` | `_standard` ← `bg-kanto-rgb-frlg.jpg` | `art.ts` → `Scenery.tsx` |
| `bg-kanto-lgpe.jpg` | `rel-lets-go` | `_standard` ← `bg-kanto-lgpe.jpg` | idem |
| `bg-johto.jpg` | `rel-gold-silver`, `rel-crystal`, `rel-heartgold-soulsilver` | raiz `G, S, C, SS e HG.jpg` | idem |
| `bg-hoenn.jpg` | `rel-ruby-sapphire`, `rel-emerald`, `rel-omega-alpha` | raiz `R, S, E, OR e AS.jpg` | idem |
| `bg-sinnoh.jpg` | `rel-diamond-pearl`, `rel-platinum`, `rel-brilliant-shining` | raiz `D, P, Pt, BD e SP.jpg` | idem |
| `bg-unova.jpg` | `rel-black-white`, `rel-black2-white2` | raiz `B, W, B2, W2.jpg` | idem |
| `bg-kalos.jpg` | `rel-x-y` | raiz `X, Y e ZA.jpg` | idem |
| `bg-kalos-za.jpg` | `rel-legends-za` | `_standard` ← `bg-kalos-za.jpg` | idem |
| `bg-alola.jpg` | `rel-sun-moon`, `rel-ultra-sun-moon` | raiz `S, M, US e UM.jpg` | idem |
| `bg-galar.jpg` | `rel-sword-shield` | raiz `Sword e Shield.jpg` | idem |
| `bg-hisui.jpg` | `rel-legends-arceus` | raiz `Arceus.jpg` | idem |
| `bg-paldea.jpg` | `rel-scarlet-violet` | raiz `Scarlet e Violet.jpg` | idem |

## 4. Treinadores do Start (carrossel de 5s)

| Arquivo | Personagem (geração) | Origem | Consumidor |
| :-- | :-- | :-- | :-- |
| `start-red.png` | Red (Gen 1) | raiz `Red.png` | `trainers.ts` → `StartScreen.tsx` |
| `trainer-gold.png` | Gold (Gen 2) | `_standard` ← `gold.png` | idem |
| `trainer-brendan.png` | Brendan (Gen 3) | `_standard` ← `brendan.webp` | idem |
| `trainer-lucas.png` | Lucas (Gen 4) | `_standard` ← `lucas.png` | idem |
| `trainer-hilbert.png` | Hilbert (Gen 5) | `_standard` ← `hilbert.png` | idem |
| `trainer-calem.png` | Calem (Gen 6) | `_standard` ← `x trainer.webp` | idem |
| `trainer-elio.png` | Elio (Gen 7) | `_standard` ← `elio .webp` | idem |
| `trainer-victor.png` | Victor (Gen 8) | `_standard` ← `sword.webp` | idem |
| `trainer-florian.png` | Florian (Gen 9) | `_standard` ← `Florian_Scarlet.webp` | idem |

## 5. Arquivos com `skip` (sem enhance — originais fornecidos pelo autor)

| Arquivo | Motivo |
| :-- | :-- |
| `_standard/eevee.png` ← `eevee.png` (478×606) | O enhance anterior queimava o fundo; autor pediu para usar o arquivo que ele forneceu |
| `_standard/pikachu-letsgo.png` ← `pikachu-letsgo.png` (478×606) | Idem |

Mecanismo: entrada `"skip": true` (com o sha256 do bruto) em `Assets/_enhanced/enhance-manifest.json` — o `assets:enhance` ignora o arquivo e o `standardize` copia o original. Para reativar o enhance, apague a entrada do manifesto.

## 6. Onde o código consome os assets

| Arquivo | Papel |
| :-- | :-- |
| `src/domain/art.ts` | `gameArt(id)` → `logo` / `mascot` / `background` por jogo (mapas `logoByGame`, `mascotByGame`, `backgroundByGroup`) |
| `src/domain/trainers.ts` | `starterTrainers` — carrossel do Start (9 protagonistas) |
| `src/components/Scenery.tsx` | `Scenery` (fundo do grupo) + `MascotMark` (mascote do jogo) |
| `src/components/LibraryScreen.tsx` | Palco do mascote + `title-stage` (logo do jogo) |
| `src/components/IntroScreens.tsx` | Abertura: `developer.png` → `anniversary.png` → `pokemon-logo.png` |
| `src/components/StartScreen.tsx` | `pokemon-logo.png` + artes do carrossel de treinadores |
| `scripts/audit-assets.mjs` | Auditoria de cobertura (logos/mascotes por jogo) |
| `src/domain/art.test.ts` | Garante que **todo** caminho apontado por `gameArt` existe em `public/assets/` |
| `src/domain/trainers.test.ts` | Garante que as artes dos treinadores existem fisicamente |

## 7. Padrões e validação

| Tipo | Nome em `_standard/` | Padrão |
| :-- | :-- | :-- |
| Logo | `<jogo>-logo.png` | PNG, transparente, largura 1000px |
| Mascote | `<nome>.png` | PNG, transparente, altura 800px |
| Treinador | `<nome>-trainer.png` | PNG, transparente, altura 700px |
| Fundo | `bg-<regiao>.jpg` | JPG q82, 1920×1080 cover |

**Checklist ao mexer em um asset:**
1. Substitua/adicione o bruto na origem certa (raiz ou `_incoming/`, mesmo nome).
2. `npm run assets:process` (ou `assets:sync` se a origem é raiz).
3. Se o nome de destino mudou: ajuste `sync-assets.mjs` + `art.ts`/`trainers.ts` + teste correspondente.
4. Rode `npm test` e `npm run assets:audit`.
5. **Atualize este mapa** (`ASSETS_MAP.md`) — é o índice que todos consultam.
6. Apague o bruto do `_incoming/` e os intermediários do `_enhanced/` (limpeza pós-integração).

> Registro histórico de mudanças: `PLANEJAMENTO.md` · Regras do pipeline: `ASSETS_GUIDE.md` · Diretórios: `.gitignore` (Assets/, public/assets/ e saves nunca sobem ao Git).



