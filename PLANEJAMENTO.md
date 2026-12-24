# Pokémon Collection Launcher — Planejamento

> Fonte da verdade do projeto. Atualizado em 24/12/2026.
> Registros anteriores: [`docs/HISTORICO.md`](docs/HISTORICO.md) (os trechos sobre `runner.ts` e `NativePortEntry` não valem mais).
> Requisitos originais do autor: [`Ideia.txt`](Ideia.txt) (preservar).

## Como rodar

- `iniciar.bat` (ou `npm start`): compila e abre o aplicativo de desktop. Precisa de Node.js.
- `npm test` · `npm run test:e2e` · `npm run test:desktop`
- ROMs: pasta `Roms/` (reconhecidas pelo cabeçalho) ou escolhidas em Configurações (F1).

## Como os jogos abrem

| Jogos | Motor | Save em `saves/` |
|---|---|---|
| Black, White, B2, W2, Platinum, HG, SS | FullDex v1.9.3 (core melonDS embutido, tela widescreen) | Sim |
| Diamond, Pearl | melonDS 1.1 | Não (configurar no melonDS) |
| Emerald, FireRed, LeafGreen | FullDex (`--rom`, widescreen) | Sim (`emerald.sav`, via `saves_folder`) |
| Demais jogos das gerações 1 a 3 | mGBA 0.11.0 | Sim |
| Gerações 6 e 7 (3DS) | Azahar 2127.1.1 | Não (pasta própria do Azahar) |
| Switch | sem suporte | — |

Os motores são baixados dos releases oficiais para `engines/`, com versão e SHA-256 fixados em
`electron/engines.cjs`. Nada é redistribuído com o launcher.

**Validado em 24/12/2026:** o Black abriu pelo launcher (teste do autor). Os demais motores ainda não
foram testados com um jogo. Falta confirmar o carregamento do save importado de `saves-exemplos/`
(o anterior está em `saves/backup-black-2026-12-24/`).

**Importar um save do DeSmuME (`.dsv`):** com o jogo fechado, gravar os primeiros 524288 bytes como
`saves/<nome-da-rom>.sav` e afastar os `.sav.state*` antigos.

## Idiomas

Interface e textos do catálogo em PT-BR, inglês, espanhol e japonês (Configurações → Idioma).
Textos da interface em `src/domain/i18n.ts`; sinopses em `src/data/catalog.i18n.json`.
O japonês **não foi revisado por falante nativo**. O idioma do launcher não muda o idioma do jogo (vem da ROM).

## Plug and play (FullDex)

Antes de abrir, `electron/fulldex-config.cjs` grava em `saves/ssrecomp.cfg` as opções que desligam os
extras (avisos, retomada automática) e faz o Start do controle abrir o menu (DS).
**Em aberto:** o autor relatou Black sem widescreen e sem a tela de baixo. Os HUDs de equipe e mapa
voltaram ao padrão como tentativa; a causa não foi confirmada. Retomada rápida: avaliar depois.

## Som, música e carregamento

- Som ao navegar: sintetizado em `src/domain/audio.ts`.
- Música de fundo: arquivos do próprio usuário em `music/` (fora do Git; o projeto não distribui trilhas).
- Tela de carregamento com logo e Pokémon; botão Jogar na cor da versão.
- **Aguardando decisão do autor:** ano em destaque e faixa de logos (só prévias, não implementados).

## GitHub

Repositório **privado** `BrunoNogPin/Pokemon-Collection-Launcher` (remoto `origin`, branch `main`).
Contém as artes de `Assets/`, então não deve ser tornado público. Saves, ROMs, motores e músicas não sobem.

## Artes de personagens

`scripts/sync-assets.mjs` corta a sobra transparente de Pokémon e treinadores ao copiar para
`public/assets`, para centralizar e manter a escala. Os originais não são alterados.

## Código

- `electron/`: `main.cjs` (janela e IPC), `preload.cjs` (ponte), `launch.cjs` (escolha do motor),
  `roms.cjs` (reconhecimento), `engines.cjs` (instalação).
- `src/`: interface React. Catálogo em `src/data/catalog.json`.
- Artes: [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md) e [`ASSETS_MAP.md`](ASSETS_MAP.md). Hoje os originais estão em
  `Assets/_standard/` (no repositório privado).

## Pedidos ainda não atendidos (do `Ideia.txt`)

| Pedido | Situação |
|---|---|
| Card de campeão | Não feito (exige ler o save) |
| Transferir Pokémon (PKVault/PKForge) | Não feito; aba Bank é só um aviso |
| Fundo para cada jogo | Parcial: um fundo por região |
| Mapa da região e mapa-múndi por região | Não feito |
| Licença do treinador | Não feito |
| Ordenar por região e cronologia | Só por lançamento (região foi removida em 14/10) |
| Menu de pausa próprio (proporção, CRT, bilinear) | Não feito |
| Box art, letterbox | Adiados pelo autor em 24/12/2026 (dependem das ROMs) |
| Pasta de keys/BIOS nas Configurações | Não feito (campo sem efeito foi retirado) |
| Todos os saves em `saves/` | Parcial (ver tabela acima) |
| Legenda de controles e navegação por controle | Parcial: Configurações não navegam por controle |
| Visual de coletânea (referências em `Ideias de Menus/`) | Parcial: falta ano grande, faixa de capas e tela de carregamento |

Também pendente: revisar datas, sinopses e créditos do catálogo (marcados como não verificados).

## Próximos passos

1. Confirmar o save importado do Black e validar um jogo de GB/GBA.
2. Saves do melonDS e do Azahar em `saves/`.
3. Card de campeão e licença do treinador (leitura de save).
4. Visual da seleção com as referências novas.
