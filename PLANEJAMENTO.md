# Pokémon Collection Launcher — Planejamento

> Documento vivo: atualizar ao longo do desenvolvimento, registrando decisões, mudanças de escopo, validações e próximos passos.
>
> Registro inicial: 14/10/2026.
> Estado atual: scaffolding completo; catálogo gerado (22 grupos / 39 versões); MVP visual implementado e validado por testes unitários e E2E.
> Retomada em 17/10/2026: suíte verde (`npm test`: 13 testes Vitest; `npm run test:e2e`: 4 cenários Playwright; `npm run build`: Vite 8 + Electron OK). Diagnóstico de ambiente: comandos npm devem rodar com cwd dentro da pasta do projeto (uso de `--prefix` quebra a resolução de root do Vitest e gera `TypeError: Cannot read properties of undefined (reading 'config')`).

## 1. Objetivo

Criar um launcher desktop de Pokémon com apresentação semelhante a uma coletânea de jogos, inspirado nas referências fornecidas pelo autor. O aplicativo deve organizar a coleção pessoal, permitir selecionar versões e iniciar ROMs em emuladores configurados.

Características desejadas:

- Abertura comemorativa dos 30 anos da franquia.
- Tela de Start inspirada na apresentação retrô de Pokémon Red.
- Seleção horizontal de grupos de lançamento e vertical de versões.
- Fundos, logos, Pokémon de capa e box arts específicos para cada jogo.
- Navegação por teclado, mouse e controle, com legendas de comandos.
- Sinopses, regiões e créditos dos jogos.
- Licença do treinador, registro de conclusão e cards de campeão.
- Configuração de ROMs, emuladores e arquivos adicionais exigidos pelo usuário.
- Avaliação de integração com PKVault ou PKForge.
- Organização de saves, backups e configurações persistentes.

## 2. Fontes locais e referências

- Requisitos originais: `C:\Projetos\Pokemon Collection Launcher\Ideia.txt`.
- Base editorial: `C:\Projetos\Pokemon Collection Launcher\Pokemon_Main_Core_Games.md`.
- Referência de Start: `C:\Projetos\Pokemon Collection Launcher\Ideias de Menus\Ideia de Menu de start.jpg`.
- Referência de seleção: `C:\Projetos\Pokemon Collection Launcher\Ideias de Menus\ideia de seleção de jogo.jpg`.
- Assets fornecidos: `C:\Projetos\Pokemon Collection Launcher\Assets`.

Referências externas indicadas pelo autor, ainda não analisadas tecnicamente nesta etapa:

- PKVault: <https://github.com/Chnapy/pkvault>.
- PKForge: <https://github.com/sofianeelhor/PKForge>.
- Tema iconic-es-de: <https://github.com/Siddy212/iconic-es-de/tree/main>.
- Mapa de regiões: <https://www.reddit.com/r/pokemon/comments/1k68gta/pok%C3%A9world_map_2025/?tl=pt-br>.

Os requisitos originais devem ser preservados. Este documento organiza a proposta, sem tratar recomendações técnicas como decisões já aprovadas.

## 3. Estado e decisões

### Confirmado

- O usuário solicitou primeiro arquitetura e planejamento, sem iniciar o código.
- O planejamento deve ser mantido em Markdown dentro do projeto.
- Existem documentos e imagens de referência; na inspeção inicial não havia código ou manifesto de dependências.
- Stack definida e implementada: Electron + React 19 + TypeScript + Vite 8 + Vitest + Playwright.
- Escopo da etapa 1–2 (catálogo + MVP visual sem emuladores) em execução; integração de emuladores permanece adiada para a etapa 3.

### Recomendações pendentes de aprovação

- Desenvolver um launcher próprio para Windows.
- Usar Electron, React, TypeScript e Vite.
- Começar por catálogo e MVP visual, seguido de execução por emuladores externos.
- Priorizar distribuição portátil inicialmente.
- Usar JSON versionado para configurações e biblioteca pessoal no início.

### Ambiente observado

- Windows e VS Code.
- Node.js `v24.20.0` e npm `11.19.0` disponíveis.
- Python e Git disponíveis.
- Runtimes .NET presentes; a consulta `dotnet --list-sdks` não apresentou SDK instalado.
- As bibliotecas propostas ainda não estão instaladas ou em uso no projeto.

## 4. Direção técnica proposta

Um aplicativo próprio oferece liberdade para implementar abertura, navegação por lançamentos, identidade visual e coleção pessoal.

Não partir imediatamente de uma modificação do LaunchBox ou EmulationStation. Antes de reutilizar código ou temas, avaliar licenças, limites de customização e atribuições necessárias. Referência visual não equivale a permissão de redistribuição.

| Camada | Proposta | Justificativa |
| --- | --- | --- |
| Desktop | Electron | Integração com arquivos, processos e Windows |
| Interface | React + TypeScript | Componentes reutilizáveis e estados tipados |
| Desenvolvimento/build | Vite | Fluxo de desenvolvimento da interface |
| Persistência inicial | JSON versionado | Inspeção, exportação e migração simples |
| Testes | Vitest; Playwright posteriormente | Regras de domínio e fluxos de interface |
| Distribuição | Pacote portátil inicialmente | Organização de dados e emuladores |

Trade-off: Electron tende a consumir mais memória e espaço do que alternativas nativas. A escolha continua pendente de aprovação.

### Segurança

- Desabilitar `nodeIntegration` na interface.
- Habilitar `contextIsolation`.
- Expor apenas uma API restrita pela ponte entre interface e processo principal.
- Validar caminhos, entradas e argumentos.
- Executar emuladores sem concatenar comandos de shell.
- Não carregar código remoto na interface.
- Não redistribuir ROMs, BIOS ou keys.

## 5. Arquitetura lógica

```text
Interface
    ↓ API restrita
Serviços do launcher
    ├── Catálogo de jogos
    ├── Biblioteca pessoal
    ├── Configurações
    ├── Gerenciador de artes
    ├── Gerenciador de emuladores
    ├── Sessões de jogo
    ├── Gerenciamento de saves e backups
    └── Integrações externas
          ↓
    Arquivos locais e processos externos
```

Separar catálogo editorial de biblioteca pessoal. Atualizações de sinopses, créditos e artes não devem sobrescrever ROMs associadas, preferências ou progresso do usuário.

| Entidade | Dados previstos |
| --- | --- |
| Grupo de lançamento | Identificador, ordem e jogos agrupados para navegação vertical |
| Jogo | Identificador estável, título, versão, região, geração, plataforma, datas, sinopse e créditos |
| Perfil de emulador | Executável, argumentos, diretório de trabalho e capacidades |
| Registro pessoal | ROM, perfil escolhido, favorito e conclusão |
| Sessão | Jogo, início, encerramento e duração registrada |
| Card de campeão | Dados e imagem associados à conclusão |
| Arte | Arquivo local, origem, autoria e condições de uso |

## 6. Fluxo de telas

### 6.1 Abertura

1. Logo Bvglm em fundo branco.
2. Comemoração dos 30 anos em fundo branco.
3. Aviso de projeto de fã.
4. Tela de Start.
5. Seleção de jogos.

As três primeiras telas poderão avançar automaticamente e ser puladas. O aviso deve informar que o projeto não é oficial e não fornece jogos, BIOS ou keys. Um aviso não substitui análise de direitos autorais e licenças.

### 6.2 Start

- Logo em destaque e composição retrô inspirada na referência.
- Indicação de Enter/Start para continuar.
- Transição suave para a coleção.
- Opção de reduzir animações.
- Não assumir autorização para redistribuir telas originais dos jogos.

### 6.3 Seleção de jogos

- Fundo relacionado ao jogo selecionado.
- Painel lateral com título, plataforma, região, ano e sinopse.
- Área principal com Pokémon de capa ou arte alternativa.
- Faixa inferior com grupos de lançamento.
- Rodapé com comandos disponíveis.
- Preservar a última versão escolhida em cada grupo.

| Entrada | Ação proposta |
| --- | --- |
| Esquerda/direita | Trocar grupo de lançamento |
| Cima/baixo | Trocar versão dentro do grupo |
| Enter/botão de confirmar | Abrir ações do jogo |
| Esc/botão de voltar | Voltar |
| Atalho de menu | Abrir configurações |

Geração não é sinônimo de grupo de lançamento. Red/Green/Blue, Yellow, Gold/Silver e Crystal podem ser grupos separados. Ainda decidir se Yellow aparece entre Red/Green/Blue e Gold/Silver ou integra um agrupamento maior.

### 6.4 Ações do jogo

- Iniciar jogo.
- Associar ou alterar ROM.
- Consultar sinopse e créditos.
- Consultar região/mapa, conforme escopo aprovado.
- Marcar como concluído.
- Consultar card de campeão.

## 7. Catálogo e ordenação

Converter a base editorial em dados estruturados após revisão:

- Separar versões atualmente listadas na mesma linha.
- Incluir Green explicitamente.
- Definir plataforma e região.
- Diferenciar remakes, versões aprimoradas e Legends.
- Padronizar títulos e créditos.
- Definir mercado de referência para datas de lançamento.

Recomendação: primeira data de lançamento mundial como ordenação principal, preservando datas regionais como informação adicional.

Ordens previstas:

1. Lançamento: prioridade inicial.
2. Região: agrupamento alternativo.
3. Cronologia narrativa: etapa posterior, explicitamente identificada como interpretação editorial, não ordem oficial universal.

## 8. Emuladores e execução

O launcher não emula consoles. Cada integração será um adaptador para um emulador externo ou um port nativo (recomp).

### 8.1 Dois modos de execução

| Modo | Descrição | Exemplos |
|---|---|---|
| **Emulador** | Executável genérico por plataforma que recebe um caminho de ROM via CLI | melonDS (NDS), mGBA (GBA/GBC/GB), Azahar (3DS) |
| **Port nativo (recomp)** | Executável específico por jogo, com código recompilado nativamente, que recebe uma ROM via CLI | ssrecomp (SoulSilver), Gen4Recomp/nativeplat (Diamond/Pearl/Platinum), EmeraldRecomp (Emerald), pokerecomp (Gen 1–2 GBC) |

Fluxo de execução:

1. Validar ROM e executável configurados.
2. Preparar argumentos conforme o perfil (emulador ou port nativo).
3. Iniciar o processo.
4. Registrar a sessão.
5. Acompanhar o encerramento quando possível.
6. Restaurar foco/apresentação do launcher.

### 8.2 Ports nativos (recomps)

Descoberto em 29/10/2026: uma ecossistema de **recomp** (recompilação estática) e **reimplementações** que oferecem execução nativa de jogos Pokémon no PC, sem emulação:

- **Static recompilation**: código ARM é recompilado para C++ ou C nativo via symbol maps de decompilações (pokeheartgold, pret). Hardware subsystems (2D GPU, áudio, save) são gerenciados por um núcleo embarcado (ex: melonDS 1.1 patchado). Ex: ssrecomp (SoulSilver), Gen4Recomp/nativeplat (Diamond/Pearl/Platinum), EmeraldRecomp.
- **Reimplementação from-scratch**: engine reescrita do zero em um framework moderno (ex: Godot 4). Ex: pokerecomp (Gen 1–2 GBC).

Recursos típicos oferecidos pelos recomps:
- **Widescreen** dinâmico (renderização 16:9 ou proporcional)
- **60 FPS** (interpolação de frames ou tick rate aumentado)
- **Single-screen UI** (para jogos dual-screen como DS)
- **4x upscaling** de geometria 3D
- **Integrated save editors**
- **Pal Park GBA bridging** (dual-slot)
- **LAN / online relay multiplayer**
- **Camera control** (ajuste de perspectiva)
- **Speed control, snapshots, quick-save**

**Alinhamento de preservação**: todos os recomps seguem o modelo "traga sua própria ROM" (clean-room). Nenhum asset, ROM, BIOS ou código proprietário é distribuído pelo projeto. O usuário fornece um dump legal verificado por SHA-1. Isso está alinhado com a política de segurança do launcher (seção 4): `Não redistribuir ROMs, BIOS ou keys`.



> **Nota sobre `pokemon-ds-widescreen`** (descoberto 29/10/2026): fork do ssrecomp que amplia para todos os 7 jogos DS Pokémon (Black 2, White 2, Black, White, SoulSilver, HeartGold, Platinum). Frontend C++/ImGui com menus de configuração, seleção de jogo e layout — referência de UI para a tela de Settings do launcher. Licença GPL-3.0.

| Jogo | Port | portId | SHA-1 do ROM | Recursos |
|---|---|---|---|---|
| Diamond | nativeplat | gen4recomp | `a46233d8b79a69ea87aa295a0efad5237d02841e` | 4x upscaling, widescreen, save editor, Pal Park, LAN |
| Pearl | nativeplat | gen4recomp | `99083bf15ec7c6b81b4ba241ee10abd9e80999ac` | 4x upscaling, widescreen, save editor, Pal Park, LAN |
| Platinum | nativeplat | gen4recomp | `0862ec35b24de5c7e2dcb88c9eea0873110d755c` | 4x upscaling, widescreen, save editor, Pal Park, LAN |
| HeartGold | ssrecomp | ssrecomp | (a confirmar) | Single-screen merged UI, 16:9 widescreen, 60fps |
| SoulSilver | ssrecomp | ssrecomp | `f8dc38ea20c17541a43b58c5e6d18c1732c7e582` | Single-screen merged UI, 16:9 widescreen, 60fps |
| Black | pokemon-ds-widescreen | pdsw | (a confirmar) | Widescreen, 60fps, enhanced melonDS |
| White | pokemon-ds-widescreen | pdsw | (a confirmar) | Widescreen, 60fps, enhanced melonDS |
| Black 2 | pokemon-ds-widescreen | pdsw | (a confirmar) | Widescreen, 60fps, enhanced melonDS |
| White 2 | pokemon-ds-widescreen | pdsw | (a confirmar) | Widescreen, 60fps, enhanced melonDS |
| Emerald | EmeraldRecomp | emerald-recomp* | (a confirmar) | Widescreen, 60fps |
| Red/Blue/Yellow | pokerecomp | pokerecomp | (múltiplos) | Engine Godot 4, widescreen, 60fps |
| Gold/Silver/Crystal | Recomp | (em desenvolvimento) | (a confirmar) | Widescreen, 60fps |

> \* `emerald-recomp` é placeholder — ID exato e SHA-1 precisam ser confirmados.
> \* `pdsw` (pokemon-ds-widescreen) — fork de ssrecomp usando melonDS para jogos não-SS/HG.
> \* `hgssrecomp` substituído por `ssrecomp` — o portId real no catálogo estático é `ssrecomp`.


**Integração no launcher (etapa 3):**
- Cada port nativo é configurado como um `NativePortEntry` (executável + argumentos + ROM SHA-1 esperado + recursos).
- O catálogo marca quais jogos têm port nativo disponível (`nativePortId`).
- Na tela de seleção, um ícone de "PC nativo" ou "Recomp" indica jogos com port disponível.
- O usuário pode alternar entre "Jogar via emulador" e "Jogar via port nativo" na ação de início.
- Preferência: se um port nativo está configurado e a ROM corresponde ao SHA-1, sugerir o port nativo como padrão (experiência superior: widescreen + 60fps + single-screen).

Capacidades a validar por emulador:

- Abertura de ROM pela linha de comando.
- Tela cheia.
- Diretório de saves configurável.
- Filtros ou opções controláveis externamente.
- Comportamento do processo durante a execução.
- Configurações e arquivos adicionais necessários.

Estratégia proposta: validar primeiro um emulador para GB/GBC/GBA e depois ampliar para DS, 3DS e outras plataformas. Nenhum emulador foi escolhido ou validado ainda. Priorizar também a integração de pelo menos um port nativo (recomp) como prova de conceito — recomendado: Gen4Recomp (Diamond/Pearl/Platinum) por ser o mais maduro e documentado.

Distribuir emuladores junto ao launcher fica para etapa posterior, condicionada à análise de licença, dependências, atualizações e compatibilidade. Idem para ports nativos: o launcher fornece a integração/configure Wizard; o usuário baixa e aponta o executável do port.

## 9. Saves, backups e ferramentas externas

Diretório desejado: `C:\Projetos\Pokemon Collection Launcher\saves`.

Criar essa pasta não faz emuladores gravarem nela automaticamente. Cada adaptador deve validar suporte a redirecionamento. Quando não houver suporte, avaliar sincronização segura ou manter o caminho original.

Regras:

- Backup antes de alterações ou transferências.
- Separação por jogo e perfil.
- Distinguir save normal de save state.
- Evitar edição enquanto o emulador estiver executando.
- Nunca sobrescrever saves silenciosamente.
- Definir fluxo de recuperação em caso de falha.

### PKVault/PKForge

- Fase inicial: configurar e abrir a ferramenta como aplicativo externo.
- Fase avançada: avaliar API/CLI, formatos, licenças e navegação por controle antes de integrar transferências diretamente.
- Escolha entre ferramentas pendente: repositórios ainda não analisados nesta etapa.

## 10. Artes e identidade visual

Por jogo, prever fundo, logo, Pokémon de capa e box arts americana/japonesa.

Priorizar arquivos locais e manifesto de origem, autoria e condições de uso. Download automático é posterior, com fontes aprovadas e cache. Não baixar indiscriminadamente imagens da internet.

Fallback: fundo temático e título quando faltar arte. A navegação básica deve funcionar offline.

Separar as configurações:

- Launcher: resolução da janela, modo de tela e animações.
- Emulador: proporção, filtros, resolução interna e layouts quando suportados.
- Letterbox durante o jogo: depende da integração.

Menu de pausa sobreposto capaz de alterar qualquer emulador não integra a promessa do MVP. CRT, bilinear filtering e outros ajustes exigem avaliação por adaptador.

Idiomas previstos no requisito original; idiomas suportados e estratégia de tradução ainda precisam ser definidos.

## 11. Organização de dados proposta

Estes diretórios são propostas e não foram criados nesta etapa.

| Caminho | Uso |
| --- | --- |
| `C:\Projetos\Pokemon Collection Launcher\data` | Configurações e biblioteca pessoal |
| `C:\Projetos\Pokemon Collection Launcher\saves` | Saves quando suportado |
| `C:\Projetos\Pokemon Collection Launcher\backups` | Cópias de segurança |
| `C:\Projetos\Pokemon Collection Launcher\logs` | Diagnóstico |
| `C:\Projetos\Pokemon Collection Launcher\media` | Artes do catálogo |

Verificar permissão de escrita. Instalação em pasta protegida do Windows exigirá outro diretório de dados. Versionar formatos persistidos e planejar migrações; manter catálogo separado de dados pessoais.

## 12. Marcos de entrega

| Marco | Entrega | Critério de conclusão |
| --- | --- | --- |
| 1 — Catálogo | Jogos, versões e grupos estruturados | Identificadores únicos e metadados validados |
| 2 — MVP visual | Abertura, Start e seleção | Navegação por teclado, mouse e controle, sem exigir internet |
| 3 — Launcher funcional | ROMs, perfis e execução | Abrir jogo configurado e tratar erros sem travar |
| 4 — Coleção pessoal | Treinador, favoritos e conclusão | Dados preservados ao fechar e reabrir |
| 5 — Saves e ferramentas | Backups e integração externa | Fluxo validado sem sobrescrita silenciosa |
| 6 — Polimento | Artes, filtros, pacote portátil e créditos | Testes completos e distribuição reproduzível |

### Checklist atual

- [x] Ler requisitos e referências locais.
- [x] Inspecionar ferramentas disponíveis.
- [x] Propor arquitetura e fases.
- [x] Registrar planejamento em Markdown.
- [x] Aprovar stack e escopo do primeiro MVP.
- [x] Definir grupos de lançamento e política de datas (Yellow e versões aprimoradas como grupos próprios; datas marcadas como não verificadas).
- [x] Revisar e estruturar catálogo (gerado por script a partir de `Pokemon_Main_Core_Games.md`: 22 grupos, 39 versões).
- [x] Implementar e validar MVP visual (abertura, Start e seleção; teclado/mouse/controle; testes unitários e E2E verdes).
- [ ] Escolher e validar primeiro adaptador de emulador (e port nativo opcional).
- [ ] Implementar persistência, execução e coleção pessoal.
- [ ] Analisar licenças de assets, dependências e integrações.

## 13. Plano de testes

- Navegação entre grupos e versões; preservação de seleção.
- Ordenação e consistência do catálogo.
- Persistência, migração e recuperação de configurações.
- Caminhos com espaços e caracteres acentuados.
- ROM ausente, executável inexistente e argumentos inválidos.
- Controle conectado/desconectado e alternância com teclado.
- Funcionamento offline e fallback de artes.
- Encerramento inesperado do emulador.
- Backup e restauração de saves.
- Diferentes resoluções e modos de tela.
- Segurança da API exposta à interface.

Etapa atual: `npm test` (Vitest, domínio de catálogo e persistência) e `npm run test:e2e` (Playwright, fluxo abertura → Start → seleção, teclado e preservação de seleção). Pendentes da etapa 3+: ROM ausente, executável inexistente, centralização de saves e segurança da API Electron.

## 14. Pendências e riscos

1. Aprovar a tecnologia proposta e a prioridade do MVP visual.
2. Definir agrupamento dos lançamentos, incluindo Yellow e versões aprimoradas.
3. Revisar datas, plataformas, sinopses e créditos.
4. Selecionar emuladores e verificar capacidades reais.
5. Validar centralização de saves por plataforma.
6. Escolher PKVault ou PKForge após análise técnica e de licença.
7. Definir fontes de artes e permissões de uso.
8. Definir se cards de campeão serão preenchidos manualmente ou extraídos de saves. Extração automática exige análise adicional.
9. Detalhar mapa de regiões, idiomas e configurações avançadas.
10. Avaliar redistribuição de emuladores e formato final do pacote.
11. **RECOMP (novo)**: mapear quais jogos do catálogo têm ports nativos disponíveis e validar integridade do modelo `NativePortEntry`. Ver secção 8.2.

## 15. Próximo passo recomendado

Revisar sinopses e créditos do catálogo com o autor. Em paralelo, iniciar a etapa 3 com foco duplo:

1. **Adaptador de emulador**: melonDS (NDS) como candidato para DS, mGBA para GBA/GBC/GB.
2. **Prova de conceito de port nativo (recomp)**: validar a integração de Gen4Recomp (Diamond/Pearl/Platinum) como `NativePortEntry`, incluindo verificação de SHA-1 da ROM e argumentos de linha de comando.

Definir o contrato de configuração de ROMs e implementar a execução com tratamento de erros. Priorizar o recomp do jogo que o autor joga com mais frequência.

## 16. Histórico de planejamento

### 14/10/2026 — Registro inicial

- Requisitos e imagens locais inspecionados.
- Arquitetura própria para Windows proposta, com stack ainda pendente de aprovação.
- Fluxo de telas, entidades, persistência, emuladores, saves e testes definidos em nível de planejamento.
- Riscos de direitos autorais, redistribuição e limitações dos emuladores explicitados.
- Usuário solicitou registro contínuo do planejamento em arquivo Markdown.
- Criado este documento; código do aplicativo não iniciado.

### 14/10/2026 — Scaffolding, catálogo e MVP visual

- Stack aprovada e implementada: Electron + React 19 + TypeScript + Vite 8 + Vitest + Playwright; Node `v24.20.0` / npm `11.19.0`.
- Segurança do Electron: `contextIsolation` ativo, `nodeIntegration` desativado, `sandbox` ativo, CSP no `index.html` e preload expondo apenas `toggleFullscreen`.
- `scripts/generate-catalog.mjs` gera `src/data/catalog.json` a partir de `Pokemon_Main_Core_Games.md` (22 grupos, 39 versões; IDs com prefixo `rel-` nos grupos para evitar colisão com IDs de jogos); datas marcadas como `editorial-unverified`.
- `scripts/sync-assets.mjs` copia os assets fornecidos para `public/assets` no pré-build.
- MVP visual implementado: abertura (logotipo do estúdio → 30 anos → aviso de projeto de fã), tela de Start (logo, moldura retrô, "Pressione Enter / Start") e tela de seleção (faixa horizontal de lançamentos por ano/região, versões em pilha vertical, painel de detalhes com sinopse e créditos).
- Fundos de tela por região com paisagens vetoriais de fallback (sem artes oficiais por jogo nesta etapa).
- Navegação por teclado (setas, Enter, Esc), mouse (cliques na faixa e nas versões) e controle (Gamepad API com repetição de direcional); preferências de animação reduzida, pular abertura e ordenação persistidas em `localStorage` (`pokemon-collection.visual.v1`) com validação de schema.
- Validação: `npm run build` (tsc + vite) sem erros; `npm test` com 9 testes verdes (catálogo, navegação, persistência); `npm run test:e2e` com 3 cenários Playwright verdes (abertura → Start → biblioteca, navegação por teclado, preservação da seleção).
- Ainda pendente nesta fase: artes por jogo, associação de ROMs e execução de emuladores (etapa 3).

### 14/10/2026 — Nova tela de Start, limpeza da biblioteca e integração de artes (RGBY)

- Tela de Start redesenhada conforme referência do autor: fundo branco, logotipo Pokémon (`Pokemon Logo.png`), texto "Collection Edition", personagem Red (`Red.png`) entrando pela direita com animação de slide (inspirada nos jogos originais), um único botão "Press Start" e rodapé "2026 BVGLM TECHSOLUTIONS".
- Abertura atualizada para os novos assets PNG (`developer.png`, `pokemon-logo.png`); `scripts/sync-assets.mjs` ajustado aos PNGs convertidos pelo autor (inclui logos de versão, mascotes e fundo Kanto RGBY).
- Removida a ordenação por região: `SortOrder` eliminado de `catalog.ts`, `storage.ts` e da UI; ordenação fixa por ano de lançamento (`orderedGroups()` sem parâmetro).
- Biblioteca limpa: cabeçalho repetido ("Kanto · Geração 7"), seletor de ordenação, mensagens de status/rodapé com asterisco e dicas redundantes (F1, controle, contagem de jogos) removidos; créditos agora expandidos por padrão.
- Faixa de lançamentos simplificada: apenas o ano em negrito, sem caixa de fundo; centralização corrigida com viewport + track posicionado a partir do centro (elimina o transbordo para a direita).
- Novo módulo `src/domain/art.ts` com `gameArt(gameId)`: Red/Green/Blue/Yellow recebem logo da versão, mascote PNG (Charizard/Venusaur/Blastoise/Pikachu) e fundo Kanto (`kanto-rgb-yellow-bg.jpg`) no palco e na cenografia, com fallback para títulos/paletas estilizadas quando não há arte.
- Validação: `npm run assets:sync`, `npm run build` (tsc + vite), `npm test` (9 testes), `npm run test:e2e` (3 cenários Playwright) e `npm run test:desktop` (smoke Electron) — todos verdes.

### 14/10/2026 — Ajustes de layout, abas Jogos/Bank e correção da abertura

- Start: Red centralizado (animação de entrada pela direita termina no centro); logo, "Collection Edition", "Press Start" e rodapé reposicionados em coluna (botão e rodapé ancorados abaixo do personagem).
- Biblioteca reorganizada em 4 colunas: painel de detalhes menor e centralizado verticalmente; lista de versões agora vertical à esquerda do palco; mascote da capa centralizado, sem card, nome ou rótulo "Pokémon de capa"; logo/título da versão migrado para a coluna da direita (quadrado 2 da anotação).
- Novo comando `view` (`input.ts`): teclado `B` e gatilhos `LB`/`RB` do controle alternam entre **Jogos** e **Bank**; abas no topo da biblioteca (quadrado 6) e atalho listado nos hints (quadrado 7).
- Modo **Bank**: painel placeholder ("Pokémon Bank — chega em próxima etapa") com faixa de lançamentos oculta; estrutura pronta para receber organização/transferência de Pokémon.
- Correção da abertura: `skipIntro` deixou de ser persistido automaticamente ao chegar à biblioteca (causa raiz de "logo do dev e disclaimer não aparecem no início"); a abertura agora toca a cada inicialização, com "Pular" disponível.
- Validação: `npm run build`, `npm test` (9 testes) e `npm run test:e2e` (4 cenários, incluindo alternância Jogos/Bank por teclado e clique) verdes; `npm run test:desktop` (smoke Electron) verde.

### 15/10/2026 — Start com Red dimensionado e acervo completo de logos/fundos

- Start: Red reduzido para caber no quadrado central (`min(43vh, 410px)`, base a 14vh) com `image-rendering: pixelated` para preservar o estilo retrô; não cobre mais logo/Press Start.
- `scripts/sync-assets.mjs` reescrito com `path.join` (preserva nomes com `%3F`, `%21`, `é` e espaços), 43 arquivos mapeados e limpeza automática de destinos obsoletos — evita acúmulo de órfãos em `public/assets`.
- `src/domain/art.ts` expandido: 25 logos oficiais por jogo (RGBY, DP/BDSP, BW/B2W2, XY, SwSh, SM/USUM, LGPE, Legends: Arceus, Scarlet/Violet); fundo por grupo gerado a partir do catálogo cobrindo os 22 grupos (Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar, Hisui, Paldea); mascotes reutilizados em FRLG/LGPE (Charizard/Venusaur/Pikachu).
- Fundo Kanto antigo (`kanto-rgb-yellow-bg.jpg`) substituído pelo novo `bg-kanto-frlg-lgpe.jpg` (cobre RGBY + FRLG + Let's Go); jogo sem logo no acervo mantém o título estilizado.
- Novo teste `art.test.ts` valida mapeamento (logos/fundos por jogo) e **existência física** dos arquivos apontados em `public/assets` (≥35 arquivos únicos).
- Validação: `npm run assets:sync` (43 arquivos), `npm run build`, `npm test` (13 testes), `npm run test:e2e` (4 cenários) e `npm run test:desktop` — todos verdes.

### 17/10/2026 — Retomada: suíte verde, inventário de assets e viabilidade recompilação × emulação

- Diagnóstico de ambiente: `npm` com `--prefix` quebra o root do Vitest (`TypeError: ... reading 'config'`); rodar com cwd na pasta restaura o verde. Stack restaurada ao original: Vite 8.3.4 + Vitest 5.0.5.
- Validação: `npm test` (13 testes), `npm run test:e2e` (4 cenários), `npm run build` (tsc + vite) — todos verdes.
- Inventário de assets (`Assets/` → `public/assets`, 43 arquivos): fundos cobrem os 22 grupos; logos cobrem 25/39 versões; mascotes cobrem 7/39 (só Kanto RGBY + reuso FRLG/LGPE). Faltam 14 logos (GSC, RSE, FRLG, Pt, HGSS, ORAS, Z-A) e ~32 mascotes (Ho-Oh, Lugia, Suicune, Groudon, Kyogre, Rayquaza, Dialga, Palkia, Giratina, Reshiram, Zekrom, Kyurem, Xerneas, Yveltal, Solgaleo, Lunala, Necrozma, Eevee, Zacian, Zamazenta, Koraidon, Miraidon etc.).
- Recompilação × emulação (pesquisa out/2026): recompilação prática só existe de forma experimental para GBA (EmeraldRecomp/gbarecomp, pokeemerald-native via pret — exigem ROM própria, MSYS2/CMake/SDL2, status preview). GB/GBC, DS, 3DS e Switch não têm recompilação jogável para Pokémon; cenário de recomps maduro é N64/X360/PS2, não Nintendo portátil. Yuzu/Ryujinx mortos (ação Nintendo 2024); 3DS = Azahar (sucessor do Citra); DS = melonDS; GBA = mGBA; Switch sem caminho redistribuível.
- Decisão proposta: emulação externa como via principal (launcher não emula, só orquestra — exige ROM/BIOS do usuário, sem redistribuir), com spike opcional de build nativo de Emerald como vitrine. Próximo passo depende de priorização do autor (pergunta aberta em 17/10/2026).

### 17/10/2026 (noite) — Padronização de assets, blindagem GitHub e esqueleto da etapa 3

- `.gitignore` blindado: `Assets/`, `public/assets/`, `saves/`, ROMs, saves. Repositório público = código + placeholders; acervo local nunca sobe.
- `ASSETS_GUIDE.md` reescrito: padrão profissional (logo PNG 1000px, mascote PNG 800px altura, treinador PNG 700px, fundo JPG 1920×1080 cover), fluxo `_incoming/` → `_standard/` → `_needs-attention/`, seção "GitHub sem risco".
- Novo `scripts/standardize-assets.mjs` + `npm run assets:standardize` (sharp; sem upscale).
- Esqueleto etapa 3: `runner.ts`, `validation.ts`, `runner.test.ts` (4 testes). `saves/` na raiz como manda o `Ideia.txt`.
- Validação: `npm test` (17 testes), `npm run test:e2e` (4 cenários), `npm run build` — todos verdes.

### 18/10/2026 — Leva de assets organizada + carrossel de protagonistas + menu de configurações

- Sharp instalado (`npm i -D sharp`) e `standardize` com sharp real: 54 arquivos `_incoming/` → `_standard/` (sem upscale, `withoutEnlargement: true`); 0 para `_needs-attention/` (tudo com alfa).
- `sync-assets.mjs` expandido para 91 arquivos: 12 logos novos, 28 mascotes novos, 8 treinadores (`trainer-<nome>.png`, 700px altura). Emerald corrigido (era mascote, agora `emerald-logo.png`).
- `art.ts` expandido: logos 25→38, mascotes 7→38. Auditoria: logos 38/39, mascotes 38/39 — só `legends-za` falta (jogo futuro, sem arte oficial no lote).
- Carrossel do Start: `trainers.ts` (9 protagonistas em ordem de geração: Red→Gold→Brendan→Lucas→Hilbert→Calem→Elio→Victor→Florian), troca a cada 5s (sai esquerda, entra direita), `trainers.test.ts` valida ordem + existência física. Reduzido com `reducedMotion`.
- Menu de configurações (F1 abre, Esc fecha): `settings.ts` (idioma, gráficos, letterbox, pastas, emuladores) + `settings.test.ts` + `SettingsScreen.tsx` + persistência `pokemon-collection.settings.v1`. Seções do `Ideia.txt`: idioma, resolução/modo/box art, letterbox, ROMs/saves/BIOS/emuladores (mGBA/melonDS/Azahar).
- Validação: `npm test` (23 testes), `npm run test:e2e` (5 cenários, incluindo F1/Esc), `npm run build` — todos verdes.

### 18/10/2026 (noite) — Lote fechado: catálogo 100% coberto + mascote maior

- Nova leva padronizada via sharp (9 arquivos): `zygarde.png`, `pokemon-legends-za-logo.png`, `ho-oh-hg.png`, `lugia-ss.png`, `charizard-firered.png`, `venusaur-leafgreen.png`, `bg-kanto-rgb-frlg.jpg`, `bg-kanto-lgpe.jpg`, `bg-kalos-za.jpg`.
- `art.ts`: `legends-za` completo (logo + Zygarde + fundo próprio `bg-kalos-za.jpg`); FRLG com Charizard (FireRed) e Venusaur (LeafGreen) dedicados; HGSS com Ho-Oh HG e Lugia SS próprios; Kanto dividido em 2 fundos (RGB/FRLG vs Let's Go). `sync-assets.mjs` → 100 arquivos; `audit-assets.mjs` com `legends-za` nos dois Sets.
- Auditoria final: **logos 39/39, mascotes 39/39 — catálogo 100% coberto**.
- Mascote da biblioteca aumentado para o quadrado da referência do autor: `.mascot-art` de `max-width 460px/max-height 52vh` para `width min(34vw,560px)/height 62vh` (object-fit contain, sem distorção).
- Validação: `npm test` (23 testes), `npm run build` — verdes.

### 18/10/2026 (madrugada) — Pipeline de enhance por IA (rembg + Real-ESRGAN) e ajustes de UI

- **`Remoção de fundo e Upscaling.md` implementado** como `scripts/enhance-assets.py` (`npm run assets:enhance`): rembg (`isnet-general-use`) só em logo/mascote/treinador sem transparência real; Real-ESRGAN x4 (ncnn/Vulkan, GPU) só nas fontes abaixo do alvo; fundos `bg-*` sempre pulados. Cache por SHA-256 em `_enhanced/enhance-manifest.json` (`--force`, `--matting`). Real-ESRGAN baixado para `tools/realesrgan/` (release v0.2.5.0).
- `standardize-assets.mjs` agora **prefere `Assets/_enhanced/` sobre `_incoming/`**; log reporta quantos vieram do enhance. Novos scripts: `assets:enhance`, `assets:process` (enhance → standardize → sync).
- Primeira leva: **36 arquivos upscaleados** (mascotes 475→800px, treinadores 360→700px, logos <1000→1000px), 22 já no padrão, 3 fundos pulados, 0 em `_needs-attention/`. `public/assets/` com 100 arquivos (66.4 MB).
- Fundos reentregues sem prefixo (`Kanto.jpg`, `Kanto Lestgo.jpg`, `Kalos Legends ZA.jpg`) renomeados para `bg-*.jpg` em `_incoming/` — voltaram ao fluxo (antes caíam como "mascote" em `_needs-attention`).
- `.gitignore`: `saves-exemplos/`, `tools/realesrgan/`, `tools/*.zip`.
- UI: nome/geração do treinador removidos do Start (só arte + botão); palco do mascote reestruturado (coluna, arte encostada na base) com **linha azul de pedestal** sob o Pokémon de capa (`.mascot-line`, 58vh + linha).
- `ASSETS_GUIDE.md` atualizado (etapa de enhance, fluxo `assets:process`, convenção `bg-` para fundos, lacunas zeradas).
- Saves reais do autor em `saves-exemplos/` (Gen 1–7 + Switch: `.sav`, `.dsv`, `sav.dat`, `main` 3DS/Switch, `SaveData.bin`) — base para validar o parser da etapa 3.
- Validação: `npm test`, `npm run build` — verdes.

### 18/10/2026 (manhã seguinte) — Enhance sob demanda, Dialga dedicado e limpeza do acervo

- **Nova leva do autor em `_incoming/`**: logos Ultra Sun/Moon (novas) + Suicune novo (348px com "falso transparente" — quadradinhos queimados no RGB).
- **Enhance nos 6 arts pedidos**: Charizard (Red), Venusaur (Green), Pikachu (Yellow), Ho-Oh (Gold), Suicune (Crystal), Necrozma-Lunala (Ultra Moon). Charizard (1771×1440) e Ho-Oh (840×859) já estavam no padrão (processo confirmou, sem ação); Suicune = rembg + Real-ESRGAN → 800×800 sem resíduos (máscara com `post_process_mask` + maior componente conectado mantido); Necrozma já vinha enhanceado (1065×800, verificado).
- **Bug corrigido no `enhance-assets.py`**: PNGs em modo paleta ('P' — Eevee, Pikachu Let's Go, Green Version) perdiam o alfa no Real-ESRGAN (fundo preto/branco queimado no lugar da transparência). Agora força `.convert('RGBA')` antes do upscale; rembg ganhou `post_process_mask=True`.
- **Mecanismo `skip`** no `enhance-manifest.json`: arquivos marcados com `"skip": true` são "fornecidos pelo autor — sem enhance" (Eevee e Pikachu Let's Go usam os originais 478×606 que ele forneceu).
- **Green Version**: logo de 300px com fundo preto queimado → enhance → 1000×503 com transparência real.
- **Dialga com artes dedicadas**: `dialga.png` = Dialga do Diamond 2006, `dialga-bd.png` = Brilliant Diamond (antes o art do BD se passava pelo Dialga original no Diamond). `art.ts` + `art.test.ts` cobrem os dois.
- **Let's Go, Pikachu!** ganhou mascote próprio `pikachu-letsgo.png` (não reutiliza mais o Pikachu do Yellow); Let's Go Eevee segue com `eevee.png` fornecido pelo autor.
- **Logos Ultra Sun/Moon**: os webp da raiz foram substituídos pelas novas do autor (PNG 1000px via pipeline); `art.ts` aponta para `.png`.
- **UI**: linha azul de pedestal (`.mascot-line`) removida do palco do mascote — não foi pedida.
- **Limpeza do acervo** (pedido do autor): `_incoming/` e `_enhanced/` esvaziados após a integração (só o `enhance-manifest.json` fica, como cache); raiz `Assets/` reduzida aos **36 arquivos realmente mapeados** no `sync-assets.mjs`; órfãos removidos (`Disclaimer.jpg`, textboxs, `Logo do Dev.jpg`, jpg do grupo Kanto, logos Ultra antigas) + 3 gerados órfãos do `_standard/` (`pokemon-legends-arceus-logo-logo.png`, `pokemon-legends-z-a-logo.png`, `pokemonemerald.png`). `classify()` dos scripts passou a tratar `*Version*.png` como logo.
- **`ASSETS_MAP.md` criado**: mapa mestre arquivo → destino `public/assets/` → uso no código (39 jogos, 22 grupos, 9 treinadores, abertura/Start, receitas de atualização e checklist). Cross-linkado no `ASSETS_GUIDE.md` — atualizar sempre que mexer em `sync-assets.mjs`/`art.ts`/`trainers.ts`.
- Validação: `npm test` (23), `npm run build`, `assets:audit` (logos 39/39, mascotes 39/39) — verdes. `public/assets/` com 102 arquivos.

### 29/10/2026 — Descoberta de ecossistema de recomps (ports nativos)

- **Descoberta**: repositórios no GitHub oferecem execução nativa de jogos Pokémon no PC via **recompilação estática** ou **reimplementação from-scratch**, com widescreen, 60fps, single-screen UI (DS) e outros recursos.
- **Projetos identificados**:
  - **ssrecomp** (ClickingMaster, 124 stars): SoulSilver — recompilação estática ARM9→C++ via pokeheartgold decompilação; núcleo melonDS 1.1 patchado para GPU 2D/som/save. Single-screen merged UI, 16:9 widescreen, 60fps interpolation. SHA-1 do ROM: `f8dc38ea20c17541a43b58c5e6d18c1732c7e582`.
  - **Gen4Recomp / nativeplat** (sohamb117): Diamond, Pearl, Platinum — C da decompilação pret → WebAssembly → native C via wasm2c. 4x 3D upscaling, widescreen dinâmico, editor de saves integrado, Pal Park GBA bridging, LAN/online relay. Binários pré-compilados para Windows/macOS/iOS.
  - **EmeraldRecomp**: Emerald — recurso semelhante aos Gen 4.
  - **pokerecomp** (Decryptu, 45 stars): Red/Blue/Yellow/Gold/Silver/Crystal — reescrita completa em Godot 4 (não é recompilação; engine from-scratch). Single executable por plataforma.
  - **pokemon-gen4-fps-unlocker** (ITotalJustice): patch simples de ROM (still precisa de emulador).
- **Contexto atualizado**: o registro de 17/10/2026 afirmava que "DS não têm recompilação jogável para Pokémon". Em 12 dias, o cenário mudou radicalmente — ssrecomp e Gen4Recomp são projetos maduros, documentados e com binários disponíveis. O ecossistema agora abrange Gen 1–4 + GBA.
- **Impacto na arquitetura**: estender o modelo `runner.ts` com `NativePortEntry` — um port nativo é configurado como executável + argumentos + SHA-1 do ROM esperado + recursos (features). Um jogo pode ser jogado via emulador OU via port nativo; o launcher oferece ambas as opções, sugerindo o nativo quando disponível por oferecer widececra + 60fps superior.
- **Alinhamento legal**: todos os recomps seguem clean-room (traga sua própria ROM, SHA-1 verificado). Nada distribuído pelo launcher — apenas integração e orquestração. Alinhado com a política de segurança (seção 4).
- **Implementação iniciada**: extendido `runner.ts` com tipos `NativePortEntry`, `NativePortFeature`, `RunTarget` union, esquema Zod `nativePortEntrySchema` e função `nativePortForGame()`. Testes atualizados em `runner.test.ts`.
