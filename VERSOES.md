# Versões do launcher

## 0.7.1 (26/12/2026)

- O `.zip` do programa agora vem com o guia completo, com fotos: abra `GUIA.html`, na pasta do launcher. Funciona sem internet.
- README novo, feito para quem vai jogar: instalação em 4 passos, o que o computador precisa ter e dúvidas comuns.
- A partir desta versão, o programa pronto para baixar fica em Releases, no GitHub.

## 0.7.0 (26/12/2026)

- Cada Pokémon aparece com o desenho da forma dele no Bank, no card do treinador, na ficha, no mapa e no menu de pausa. São 350 formas, comuns e brilhantes.
- Entraram as formas de Alola, Galar, Hisui e Paldea, as letras do Unown, os padrões do Vivillon, Rotom, Arceus, Lycanroc, os bonés do Pikachu, as megas e outras.
- Unfezant, Frillish, Jellicent e Pyroar mostram a fêmea com o desenho dela.
- O Unown brilhante ficou mais fiel à cor oficial.
- Ainda sem desenho próprio, com o ícone comum da espécie: Silvally por tipo, Scatterbug e Spewpa por padrão, Sinistea e Polteageist raros e Dudunsparce de três partes. A Pokédex mostra só a forma comum.
- Ainda não testado: as formas no menu de pausa, com um jogo aberto.

## 0.6.0 (26/12/2026)

- Ícones novos para os 1025 Pokémon, no estilo do Pokémon HOME e do Scarlet/Violet, no lugar da pixel art: Bank, Pokédex, mapa, ficha, card do treinador e menu de pausa.
- Todos têm versão brilhante, inclusive os 89 da 9ª geração que antes mostravam a cor comum.
- Os ícones ficaram maiores e mais nítidos nas casas do Bank e da Pokédex, e o número continua legível por cima deles.
- O ovo e o Pokémon desconhecido também ganharam ícone novo. Os itens da mochila seguem em pixel art.
- As cores dos brilhantes foram refeitas a partir das oficiais; em alguns, como Cubchoo e Flapple, há pequenas diferenças.
- Ainda não testado: os ícones novos no menu de pausa dos jogos de DS, 3DS e Switch. Conferido no Yellow.

## 0.5.0 (26/12/2026)

- Jogos de Switch ficam prontos em bem menos tempo: o Scarlet foi de mais de meia hora para cerca de 12 minutos no computador de teste.
- Legends: Z-A abre na metade do tempo e roda a 60 quadros por segundo, em vez de 30. Dá para voltar a 30 no menu de pausa.
- Durante o preparo, o andamento fica no alto de qualquer tela, com o aviso para não fechar. Quando termina, uma janela avisa e oferece jogar.
- Contador novo nos quadros extras: mostra os do jogo e os que chegam à tela (30 → 60).
- Cheats vêm desligados. Ligam para todos em Configurações ou só para um jogo, na página dele.
- Com os cheats ligados, dá para adicionar itens na mochila, de um em um ou até o máximo.
- Bank: a ficha do Pokémon agora fica inteira na coluna do meio, com golpes, IVs, EVs, jogo de origem e onde foi encontrado.
- "Usar um save que já tenho" ganhou tecla: S no teclado, View no controle.
- Batalha nos jogos de DS com os botões do próprio jogo, e a sexta Poké Bola do Black e do White não fica mais cortada.
- Corrigido: no Emerald e no FireRed, o Pokémon seguidor passava por baixo do treinador ao andar para cima.
- As capas dos Pokémon voltaram à arte de antes.
- README completo, com pastas, tipos de arquivo e funções.

## 0.4.0 (26/12/2026)

- O launcher virou um programa de verdade: uma pasta com o `.exe`, sem precisar de Node.js nem do iniciar.bat.
- Quadros extras nos jogos de 3DS e de Switch: mais fluidez em PCs mais fracos. Conferido no Legends: Z-A e no Ultra Moon.
- O menu de pausa agora tem todos os ajustes dos programas, inclusive trocar os botões. Os menus deles não abrem mais por acidente.
- Controle estilo Nintendo ou padrão, no launcher e nos jogos. O analógico direito rola os menus.
- F11 alterna a tela cheia no launcher e nos jogos, e um acompanha o outro.
- Mapa: passeiam os Pokémon de todos os saves. Os de água nadam e os que voam voam.
- V volta e B avança entre as abas; no Bank, G passa ao próximo jogo; Esc na tela de Start pergunta antes de fechar.
- Interface com tamanho padrão menor, Pokémon de capa menores e todas as artes e logos com o mesmo acabamento.
- Corrigido: o Pokémon seguidor não aparecia nos jogos de GBA; o menu de pausa ficava por cima dos outros programas no Alt+Tab; o jogo de 3DS não reabria ao mudar certas opções.

## 0.3.0 (25/12/2026)

- O launcher e o jogo parecem um programa só: a tela de carregamento fica até o jogo aparecer, e o launcher volta antes de ele fechar.
- Menu de pausa do launcher nos jogos de Switch, com as configurações de cada um. Conferido em Legends: Z-A; nos outros sete, ainda não testado.
- Legends: Z-A abre bem mais rápido quando o launcher está num HD e o Windows num SSD com espaço: os arquivos de abertura passam para o SSD.
- iniciar.bat fecha a janela preta sozinho e abre direto quando nada mudou.
- O launcher ficou mais leve: as artes foram de 104 MB para 16 MB, sem diferença visível.
- Artes de Gold, Brendan, Lucas e Hilbert mais nítidas.
- Corrigido: o Esc às vezes não abria o menu de novo, e o menu podia travar ao salvar um estado.

## 0.2.0 (25/12/2026)

- Menu de pausa do launcher nos jogos de GB, GBC, GBA, DS e 3DS, com equipe, Pokémon da área, Mochila, Caixas, Pokédex, configurações e trapaças.
- Visual novo no launcher inteiro: seleção de jogos, Configurações, Pokédex, Bank, ficha do Pokémon e telas de carregamento.
- Quick Resume: o jogo volta do ponto em que parou, mesmo se o launcher for fechado com ele aberto.
- X, Y, Omega Ruby, Alpha Sapphire, Ultra Sun e Ultra Moon abrem pelo launcher, em tela cheia.
- Bank com caixas próprias: arraste ou marque vários Pokémon e mande para outro jogo, com aviso do que muda nos jogos mais antigos.
- Pokédex do launcher e de cada jogo, com filtros, e cards do treinador e de campeão.
- Legends: Z-A abre pelo launcher a partir da sua cópia, em .nup ou pasta, inclusive na versão 2.0.1. Testado só nos primeiros minutos de jogo.
- Scarlet, Violet, Let's Go Pikachu e Eevee, Legends: Arceus, Sword e Shield também ganharam abertura pelo launcher, com .nup ou pasta: ainda não testado com cópia real.
