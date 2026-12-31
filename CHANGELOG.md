# Changelog

Tudo o que mudou no launcher, da mudança mais nova para a mais antiga. O que está em "Em andamento" ainda não foi publicado: vira uma versão numerada quando o autor manda lançar.

Cada item fica num destes grupos: **Adicionado** (coisa nova), **Alterado** (funcionava de outro jeito), **Corrigido** (estava com defeito) e **Removido**.

## Em andamento

## 0.12.0 (30/12/2026)

### Adicionado

- **Trocas pela internet**, na aba nova **Trocas**, com os Pokémon das caixas do launcher:
  - **Com um amigo**, pelo código de amigo: os dois veem o que cada um oferece e confirmam juntos.
  - **Troca surpresa**: você manda um Pokémon e recebe o de alguém que também está esperando, sem saber quem é nem o que vem. O launcher pergunta antes de enviar.
  - **GTS**: peça a espécie que quer (com nível mínimo ou só brilhante) em troca de um dos seus, ou atenda ao pedido de outra pessoa. O pedido espera mesmo com os dois em horas diferentes.
  - Não precisa de conta. Nada se conecta antes de a pessoa escolher **Conectar**. O Pokémon fica guardado num cofre durante a troca: se a internet cair no meio, ele não se perde.
- **Jogos de 3DS com interface feita para uma tela só**, nos oito: X, Y, Omega Ruby, Alpha Sapphire, Sun, Moon, Ultra Sun e Ultra Moon.
  - O menu do X fica empilhado no canto de cima, à direita, com o jogo atrás. Equipe, mochila, opções e batalha usam a tela inteira.
  - Em **Interface do jogo**, no menu de pausa, você escolhe entre **Desenhada por nós**, **Com as peças do jogo** e **Original**.
  - Resumo, Pokédex, cartão, passaporte e álbum continuam como são, com as bordas preenchidas.
  - Da abertura à escolha do save, as duas telas do 3DS aparecem lado a lado, como nos jogos de DS.
  - Usa a nossa versão da peça de telas do FullDex, que não vem no `.zip`. Sem ela, os jogos continuam como antes.
- **Texturas nítidas com IA, nos jogos de 3DS:** com o Real-ESRGAN na pasta `tools/realesrgan`, a placa de vídeo refaz os desenhos do jogo com contorno limpo e as cores originais. Sem ele, vale o tratamento de antes. Raro e conhecido: na Pokédex, um Pokémon pode aparecer todo amarelo; é do programa de 3DS com imagens trocadas e passa ao ir para outro Pokémon.
- **Pokémon Sun e Pokémon Moon dentro do launcher**, com tela larga, menu de pausa, estados salvos, mochila, caixas e o save na pasta `saves`. Na primeira vez, o launcher prepara o jogo, de 10 a 20 minutos. O menu do X, a tela de salvar, a equipe, a mochila e os botões da batalha aparecem sobre o jogo, e ZL mostra ou esconde o mapa do Rotom.
- Página do projeto, em `pagina/`, com a logo, as telas e como instalar.
- **Game Boy em tela larga:** Red, Blue, Yellow, Gold, Silver e Crystal mostram mais do mapa dos dois lados, com o mesmo save, os mesmos estados salvos e o mesmo menu de pausa. Já vem ligada; desliga-se em Menu → Tela e controle, e o jogo continua do mesmo ponto. Por enquanto só no computador do autor: usa a nossa versão adaptada do FullDex (`forks/README.md`).
- **Mais opções nos jogos de Game Boy em tela larga**, cada uma ligada ou desligada no menu de pausa, sem perder o ponto do jogo: Red, Blue e Yellow
  todos coloridos; dia e noite pelo relógio do computador nesses três; câmera afastada (dois níveis); o primeiro Pokémon da equipe andando atrás de você
  (em Yellow, o Pikachu já anda; precisa da ROM de HeartGold ou SoulSilver); correr segurando B; texto instantâneo; e TM que não gasta.
- **Game Boy e Advance:** em batalhas e menus, o fundo da tela continua até as beiradas no lugar das faixas pretas. Onde a beirada é um desenho, como num mapa, fica um fundo suave. Desliga-se no menu de pausa.
- Os cheats desses jogos agora funcionam em tela larga.
- Primeiro programa adaptado por nós (fork): o FullDex, com duas correções. As laterais não piscam mais ao andar para a direita, e os jogos de Game Boy abrem direto.
- **DS em uma tela só:** na tela larga, equipe, opções, mochila, Pokédex, resumo, caixas, loja, cartão de treinador e os outros menus continuam até as beiradas, dos lados, em cima e embaixo, com o fundo do
  próprio jogo no lugar das faixas pretas, até o quadriculado de Black e White. Quem preferir o tamanho original desliga **Tela larga** (antes "Mundo em tela larga") no menu de pausa.
- DS: opção de deixar o Pokétch ou o C-Gear pequeno num canto enquanto você anda (menos em HeartGold e SoulSilver). Como os lados dos menus, usa a nossa versão do FullDex.
- DS: opções de **câmera afastada** (dois níveis) e de **adiantar o relógio do jogo**, por horas, dias ou meses.
- 3DS: opção **Texturas nítidas**. O launcher refaz, com mais detalhe, as imagens que o jogo já mostrou; cada tela nova fica nítida na próxima vez que você abrir o jogo. Vem desligada.
- 3DS: os botões e as teclas agora podem ser trocados um a um na página de controles, como nos outros consoles.
- Ultra Sun e Ultra Moon: **a tela de salvar aparece por cima do jogo**, num canto, como o Rotom. Antes o jogo encolhia para dar lugar a ela. Dá para voltar ao de antes no menu de pausa. Usa a nossa versão do FullDex.
- Ultra Sun e Ultra Moon: **batalha com desenho novo**, feito para uma tela só. Os comandos ficam numa barra no canto e os golpes em cartões, dois a dois, com a cor do tipo, letras nossas e o efeito no adversário.
  As setas andam pelos comandos e pelos golpes, e A escolhe o que está marcado; a seta para baixo não foge mais da batalha. Em japonês, coreano e chinês, a letra é a do próprio jogo.
  Em **Interface do jogo**, no menu de pausa, dá para voltar à montagem com as peças do jogo ou ao original; o jogo reabre em segundos, no mesmo ponto. Usa a nossa versão do FullDex.

### Alterado

- O projeto no GitHub agora se chama Pokemon-Collection-Edition. O endereço antigo leva ao novo.
- DS: "Afastar a câmera com o analógico direito" deu lugar à opção Câmera. Com o controle, ela não afastava nada.
- DS: "Aproximar a câmera nas batalhas" só aparece em Black, White, Black 2 e White 2, os únicos em que funciona; os Pokémon das duas versões agora também podem ser ligados neles.
- 3DS: mais tamanhos para os botões na batalha, de 50% a 200%.
- Ultra Moon: o menu do X mostra só os botões, sobre o jogo, como já era em Ultra Sun; o nome "Pokémon Refresh" não aparece mais cortado.
- 3DS: **Texturas nítidas** começa pelas letras e usa vários núcleos do processador, em vez de um só.

### Corrigido

- O jogo às vezes abria atrás de outra janela, embora já respondesse aos botões. Agora ele vem para a frente sozinho.
- 3DS: **Enter funciona no "PRESS START"** e vale como o A. Antes ele deixava a tela preta e o jogo parado. Backspace, que fazia o mesmo, não faz mais nada.
- Ultra Sun e Ultra Moon: sem controle ligado, as setas do teclado fazem o personagem andar. Antes chamavam a Poké Montaria.
- 3DS: **os controles seguem o padrão do launcher**: as mesmas teclas dos outros consoles e o estilo de controle escolhido nas Configurações.
- Jogos de Alola: **sem contorno também nas batalhas**. A opção só tirava as linhas no mundo.
- 3DS: trocar entre janela e tela cheia com o menu aberto às vezes deixava a imagem do jogo encolhida num canto.
- 3DS: a primeira preparação de um jogo podia ocupar toda a memória do computador; agora ela se ajusta à que está livre.
- 3DS: com "Texturas nítidas", os textos continuavam borrados porque as letras eram as últimas da fila, que recomeçava a cada partida.
- Ultra Sun e Ultra Moon: na batalha, com a mochila selecionada, o botão Pokémon aparecia cortado e espelhado.
- 3DS: **"Melhorar as texturas" saiu do menu.** O modo Suave enchia a memória da placa de vídeo em segundos e derrubava o jogo para menos de 20 quadros
  por segundo; o modo por IA não fazia nada, porque falta um arquivo que o programa não traz. Quem tinha escolhido um dos dois volta para o desligado. Para mais nitidez, use **Texturas nítidas**.

### Removido

- O Azahar, que só abria Sun e Moon. A pasta `engines/azahar`, se existir, pode ser apagada depois de guardar os saves que houver nela.

## 0.11.0 (28/12/2026)

### Adicionado

- **Mapa novo**, pintado a partir dos mapas oficiais dos jogos, com costas naturais, mais detalhes e as ilhas extras: Sevii, Ilha da Armadura, Tundra da Coroa, Kitakami e Academia Blueberry.
- Mapa: **171 cidades, ilhas e lugares famosos** para visitar com as setas, cada um com uma lembrança e um Pokémon. Os visitados ganham uma Poké Ball. A e D (ou LT e RT) trocam o jogo da lista.
- Mapa: 54 Pokémon voadores planam de asas abertas, na cor comum e na brilhante.
- Pokédex: as 34 formas **Gigantamax**, comuns e brilhantes, no mesmo estilo dos outros desenhos.
- **Cinco músicas próprias:** abertura, Start, jogos e mapa, Bank e Pokédex. As que você puser em `music/` continuam valendo nas abas, no lugar das nossas.
- Editor do Bank: opção **Alfa** em Legends: Arceus e Legends: Z-A (neste, ainda não testada num save de verdade).
- **Discord:** o que você está jogando aparece sozinho no perfil, com o nome do jogo, sem login e sem configurar nada.

### Alterado

- A Pokédex do launcher agora se chama **National Pokédex**, e a ficha está maior: imagem, letras e coluna.
- As barras de rolagem seguem a cor do jogo.
- O guia ganhou a logo **Pokémon Collection Edition** e um resumo do que o launcher faz.
- Mapa: sair da aba e voltar deixa você na região em que estava, e um clique numa ilha distante vai direto até ela.

### Corrigido

- Uma das fontes dos painéis não carregava no programa.

### Removido

- O botão X do teclado na Pokédex, na seleção de jogos e no mapa.

## 0.10.0 (27/12/2026)

### Adicionado

- **Modo claro e escuro** em todos os temas, em Menu → Tela e controle. Vale também no menu de pausa dos jogos.
- **Mais de uma pasta de jogos:** em Menu → Meus jogos dá para somar outras pastas e remover cada uma depois. A pasta escolhida na versão anterior continua valendo.
- Menu → Meus jogos: abrir a pasta de jogos e a pasta de saves, com o caminho de cada uma à vista.
- Pokédex: o Pokémon comemora enquanto a ficha dele é lida.

### Alterado

- As Configurações do launcher agora se chamam **Menu**, e os Créditos ficam só lá.
- **Controle:** segurando uma seta, a seleção anda sem parar; pelo analógico, anda mais depressa, como no teclado.
- Pokédex: a versão brilhante de cada forma fica na mesma fila das formas, a imagem está maior, e os comandos da ficha aparecem na parte de baixo da tela.
- Bank: avisos de selecionados e encontrados mais curtos.
- Discord: não pede mais código. O Menu mostra como adicionar o launcher uma vez em Jogos registrados.

### Corrigido

- Bank: um Pokémon encontrado na busca agora mostra a marca de selecionado.
- Bank: golpe vazio não aparece mais como "(None)" nem fica na tela ao passar para outro Pokémon.

### Removido

- O atalho do brilhante na Pokédex, os Créditos na seleção de jogos e a linha de Cheats em Meus jogos, que já tem página própria.
- Escolher outra pasta de saves. Quem já tinha escolhido uma continua com ela e pode voltar à padrão.

## 0.9.0 (27/12/2026)

### Adicionado

- **Abertura nova**, com o visual do resto do launcher: a região aparece ao fundo, e os treinadores entram em ordem sorteada, sem começar sempre pelo Red.
- **Bank: procurar.** F, ou apertar o analógico direito, abre as condições: espécie, tipos, golpe, habilidade, natureza, item, bola, sexo e brilhante. Quem combina fica aceso; os outros, apagados.
- **Bank: opções da caixa.** No nome da caixa ou numa casa vazia: mudar o nome, ordenar por número, nome ou data de captura (só a caixa ou todas) e procurar.
- **Bank: soltar Pokémon**, um ou vários, com pergunta antes.
- Bank, com os cheats ligados: copiar um Pokémon ou os selecionados, e mudar o dinheiro do jogo. O dinheiro também muda na mochila do menu de pausa.
- **Teclado na tela** para apelidos e nomes de caixa pelo controle.
- **Pokédex: formas alternativas e versão brilhante.** Tipos, atributos, altura e peso acompanham a forma.
- Pokédex: Enter (A no controle) entra na ficha, para rolar até o fim sem mouse.
- **Brilliant Diamond:** resolução, sombras e detalhe das texturas no menu de pausa, valendo na hora.
- **Discord:** mostra o jogo aberto no seu perfil. Vem desligado e pede um código que se cria de graça no site do Discord; o caminho está no guia.

### Alterado

- Esc e B não saem mais do Mapa, do Bank e da Pokédex. Para trocar de tela, Q e E (LB e RB).
- Bank: o quadro do meio usa sempre as cores do jogo do Pokémon, e a ficha abre com uma animação suave para editar.
- Bank: uma palavra só para cada coisa: "mover" (antes pegar, mandar e pôr) e "selecionar" (antes marcar).
- Editor: Guardar e Desfazer tudo mostram a tecla e podem ser alcançados com as setas. Desfazer pergunta antes.
- Editor: o analógico direito rola as listas e leva a seleção junto.
- O quadro da quantidade de itens ficou pequeno, ao lado do item, sem escurecer a tela.
- Pokédex: os filtros continuam ao trocar de jogo. X mostra o brilhante, G a outra descrição e R os filtros (X, View e Y no controle).
- Ícone do programa redesenhado, o mesmo na janela, na barra de tarefas e nos avisos, também com um jogo aberto.

### Corrigido

- Editor: os EVs podem ser mudados pelo controle.
- Brilliant Diamond: depois de passar por janela com F11, a tela cheia ficava com a imagem borrada, inclusive nas aberturas seguintes.
- Pokédex: ao trocar de jogo, a ficha mostrava por um instante lugares de outros jogos.

## 0.8.0 (27/12/2026)

### Adicionado

- **Editor de Pokémon no Bank**, com os cheats ligados: abra as opções de um Pokémon e escolha Editar. A ficha do meio vira o editor, com as duas caixas sempre à vista.
  - Página Rápido, com mudanças prontas: nível 100, talento perfeito, treino, natureza ideal, brilhante, golpes do nível, curar e amizade máxima. Marque várias e guarde de uma vez.
  - Páginas Geral, Atributos, Golpes e Mais: espécie, apelido, nível, natureza, habilidade, item, sexo, bola, IVs, EVs, golpes, forma, tipo Tera, dono e outros, conforme o jogo.
  - Numa casa vazia, dá para criar um Pokémon do nada: escolha a espécie e ele já nasce como se tivesse sido encontrado naquele jogo.
  - O editor avisa quando a combinação não seria possível no jogo e tem um botão para acertar. O save só muda em Guardar, e o launcher guarda uma cópia antes.
- Visual das telas no estilo de cada jogo: 13 desenhos diferentes, do Game Boy ao Legends: Z-A, nos painéis, cores, letras e no menu de pausa. Em Configurações → Tela e controle, o tema Dinâmico acompanha o jogo escolhido; também dá para fixar o de uma geração ou voltar ao Clássico.
- Configurações: aba Cheats, que explica o que cada um faz e em quais jogos.
- Mochila, com os cheats ligados: inclui itens do jogo que você ainda não tem, e a quantidade é escolhida de uma vez, em vez de uma por uma.
- Pokédex: categoria ("Pokémon Rato"), descrições de cada jogo em português (X, ou View no controle, mostra a próxima), fraquezas, resistências e imunidades. As regras de tipos seguem a geração do jogo aberto. As descrições foram traduzidas do inglês por um programa, sem revisão uma a uma: se achar algo estranho, avise.
- Animações no Bank e na Pokédex: o escolhido dá pulinhos, a caixa desliza, quem chega cai na casa. Respeita a opção do Windows de reduzir movimento.
- Bank: tecla para mandar o Pokémon direto para o outro lado.
- Brilliant Diamond abre pelo launcher, sem emulador, a partir da sua cópia `.nup` 1.3.0, com o menu de pausa do launcher e o estilo de controle das Configurações. O Shining Pearl já está preparado, mas espera o programa que o abre aceitar esse jogo. Abrir, pausar e gravar foram testados; o controle físico ainda não.
- Este changelog, com o que ainda não foi publicado.

### Alterado

- Bank no controle: o analógico direito troca o jogo (para cima e para baixo) e a caixa (para os lados).
- Bank no teclado: W e S trocam o jogo, A e D a caixa; Z pega e solta, X marca, C abre as opções e V manda para o outro lado.
- As abas do launcher passam a trocar com Q e E, como o resto dos menus. B e V continuam valendo fora do Bank.
- Bank: as caixas abrem mais rápido, e quem é pego na caixa do Let's Go aparece por cima da equipe.
- Menu de pausa: em Configurações, a seleção vai primeiro para as categorias e depois para as opções; voltar faz o caminho inverso.
- Configurações → Meus jogos: os jogos que faltam configurar vêm antes dos já configurados, e as opções gerais ficam no topo.
- Let's Go: a equipe fica acima da caixa, sem precisar descer tudo até ela.
- Pokédex: a ficha completa aparece na hora. Antes levava cerca de 1 segundo a cada Pokémon.
- Andar pela caixa do Let's Go ficou mais fluido, a caixa rola inteira e a seleção acompanha o analógico direito nas listas.
- Os jogos de Switch mostram a Liga vencida no card do treinador, e a tela "Emuladores" passou a se chamar "Engines".
- O projeto no GitHub voltou a se chamar Pokemon-Collection-Launcher.

### Corrigido

- Menu de pausa: Pokémon sem gênero não entortam mais a barra de vida nem o nível.

### Removido

- melonDS: os nove jogos de DS já rodam no FullDex.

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
