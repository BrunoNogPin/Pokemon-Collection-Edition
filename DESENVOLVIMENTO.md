# Para mexer no código

> O guia de quem só quer jogar é o [`README.md`](README.md).

Electron e React com TypeScript; a leitura dos saves é um programa em C# sobre o PKHeX.Core. Como tudo funciona por dentro, as decisões e o que falta
estão em [`PLANEJAMENTO.md`](PLANEJAMENTO.md); as artes, em [`ASSETS_GUIDE.md`](ASSETS_GUIDE.md); as mudanças de cada versão, em [`CHANGELOG.md`](CHANGELOG.md).

| Comando | O que faz |
|---|---|
| `npm install` | Instala o que o projeto usa |
| `npm start` | Monta e abre o launcher |
| `npm test` | Testes das regras |
| `npm run test:e2e` | Testes das telas, no navegador |
| `npm run test:desktop` | Abre o programa de verdade e confere o básico |
| `npm run package` | Monta o executável em `release/` |
| `npm run savetool:build` | Compila o leitor de saves (baixa o SDK do .NET, se faltar) |
| `node scripts/build-shim.mjs` | Refaz as pontes com os jogos, e o acelerador do preparo, depois de mexer em `electron/shim/` ou `electron/gerador/` |
| `node scripts/fork.mjs` | Baixa, compila e atualiza o nosso FullDex (Game Boy em tela larga e DS). Ver `forks/README.md` |

| Pasta do código | O que tem |
|---|---|
| `electron/` | Janela, abertura dos jogos, motores, preparo (com o acelerador, em `gerador/`) e as pontes com eles (`shim/`) |
| `src/` | As telas, os textos nos quatro idiomas e o catálogo |
| `savetool/` | Leitura e alteração dos saves (C#) |
| `Assets/` | Artes originais |
| `pagina/` | A página do projeto na internet |
| `scripts/`, `tests/` | Ferramentas do projeto e testes das telas |

## Abrir pelo código

Instale o [Node.js](https://nodejs.org) 22 ou mais novo e clique duas vezes em `iniciar.bat`. O executável não precisa disso.

## Bom saber

- Trocas: `electron/trade/` (`mqtt` rede, `identity` chaves, `trades` regras, `link` retransmissores, `service` diário em disco). Não há servidor nosso: os recados passam cifrados por retransmissores MQTT públicos.
  O Pokémon sai da caixa para `saves/launcher-trades.json` antes de qualquer troca. `node scripts/testa-trocas.mjs <pasta vazia>` põe dois launchers para trocar de verdade.
- O repositório é **privado** e contém artes de terceiros: não pode ser tornado público.
- O executável usa a coleção (`Roms/`, `saves/`, `engines/` e `music/`) da pasta mais próxima, subindo a partir dele. Por isso o que está em `release/`
  usa a mesma do projeto.
- As preferências ficam em `%APPDATA%\pokemon-collection-launcher`. Com o launcher num HD e o Windows num SSD com 10 GB livres, os arquivos de abertura
  dos jogos de Switch também vão para lá.
- Os registros de erro dos jogos de Switch ficam em `engines/recomp-data/<jogo>/logs/launcher.log`.
- O projeto é testado num PC intermediário, com 16 GB de memória e placa de vídeo dedicada.
