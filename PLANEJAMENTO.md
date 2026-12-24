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
| Gerações 1 a 3 | mGBA 0.11.0 | Sim |
| Gerações 6 e 7 (3DS) | Azahar 2127.1.1 | Não (pasta própria do Azahar) |
| Switch | sem suporte | — |

Os motores são baixados dos releases oficiais para `engines/`, com versão e SHA-256 fixados em
`electron/engines.cjs`. Nada é redistribuído com o launcher.

**Pendente de validação:** nenhum jogo foi aberto de fato ainda. A linha de comando do FullDex foi
lida no código-fonte do projeto, não testada no executável.

## Código

- `electron/`: `main.cjs` (janela e IPC), `preload.cjs` (ponte), `launch.cjs` (escolha do motor),
  `roms.cjs` (reconhecimento), `engines.cjs` (instalação).
- `src/`: interface React. Catálogo em `src/data/catalog.json`.
- Artes: [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md) e [`ASSETS_MAP.md`](ASSETS_MAP.md). Hoje os originais estão em
  `Assets/_standard/` (fora do Git: manter cópia de segurança).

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
| Idioma, box art, letterbox | Não feito (aparecem como "Em breve" ou não aparecem) |
| Pasta de keys/BIOS nas Configurações | Não feito (campo sem efeito foi retirado) |
| Todos os saves em `saves/` | Parcial (ver tabela acima) |
| Legenda de controles e navegação por controle | Parcial: Configurações não navegam por controle |
| Visual de coletânea (referências em `Ideias de Menus/`) | Parcial: falta ano grande, faixa de capas e tela de carregamento |

Também pendente: revisar datas, sinopses e créditos do catálogo (marcados como não verificados).

## Próximos passos

1. Validar a abertura do Black (e de um jogo de GB/GBA).
2. Saves do melonDS e do Azahar em `saves/`.
3. Card de campeão e licença do treinador (leitura de save).
4. Visual da seleção com as referências novas.
