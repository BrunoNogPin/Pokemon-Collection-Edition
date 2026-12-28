import { expect, test } from '@playwright/test';

// Ponte de mentira: dois saves em memória, com as mesmas respostas do processo principal.
const errors: string[] = [];
test.afterEach(() => { expect(errors.splice(0)).toEqual([]); });

test.beforeEach(async ({ page }) => {
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('pokemon-collection.visual.v1', JSON.stringify({
      schemaVersion: 1, selection: { groupId: 'rel-emerald', versions: {} }, preferences: { reducedMotion: true, skipIntro: true },
    }));
    const mon = (index: number, species: number, name: string) => ({ index, species, name, nickname: name, level: 30, shiny: false, egg: false, item: null, trainer: 'Zé' });
    const save = (trainer: string, party: unknown[], mons: unknown[]) => ({
      generation: 3, nameMax: 8, trainer, trainerId: '00001', playTime: '45:04', money: 1000, badges: 8, caught: 23, seen: 50,
      party, stored: mons.length, currentBox: 0, boxes: [{ name: 'BOX1', size: 30, mons }, { name: 'BOX2', size: 30, mons: [] }],
    });
    const saves: Record<string, ReturnType<typeof save>> = {
      launcher: save('', [], []),
      firered: save('Zé', [mon(0, 6, 'Charizard')], [mon(0, 25, 'Pikachu'), mon(1, 16, 'Pidgey')]),
      emerald: save('May', [mon(0, 257, 'Blaziken')], []),
    };
    const calls: unknown[] = [];
    Object.assign(window, {
      calls,
      launcher: {
        resumable: async () => [], onPrepareProgress: () => () => {}, onAskLeave: () => () => {}, listMusic: async () => [], onGameClosed: () => () => {}, onFullscreen: () => () => {}, quit: async () => { calls.push('quit'); }, applyWindow: async () => true, presence: async () => {},
        library: async () => ({ engines: [], roms: { emerald: 'C:\\e.gba' } }),
        trainers: async () => { const { launcher: _, ...games } = structuredClone(saves); return games; },
        boxes: async ({ gameId }: { gameId: string }) => structuredClone(saves[gameId]),
        dex: async () => ({ species: [{ species: 6, name: 'Charizard', types: [9, 2], height: 170, weight: 905 }, { species: 25, name: 'Pikachu', types: [12], height: 40, weight: 60 }], registered: [25], caught: { firered: [25] }, seen: { firered: [6, 25] }, oldTypes: {} }),
        guide: async () => ({}),
        editBoxes: async (request: { gameId: string; kind: string; box?: number; name?: string; slots?: { box: number; index: number }[] }) => {
          calls.push(request);
          const { boxes } = saves[request.gameId];
          if (request.kind === 'rename') Object.assign(boxes[request.box!], { name: request.name, named: true });
          if (request.kind === 'release') for (const slot of request.slots!) boxes[slot.box].mons = (boxes[slot.box].mons as { index: number }[]).filter(entry => entry.index !== slot.index);
          return { ok: true, boxes: structuredClone({ [request.gameId]: saves[request.gameId] }) };
        },
        movePokemon: async (request: { confirmed: boolean; from: { gameId: string; slots: { box: number; index: number }[] }; to: { gameId: string; box: number; index: number } }) => {
          calls.push(request);
          const { from, to, confirmed } = request;
          const list = (gameId: string, box: number) => (box === -1 ? saves[gameId].party : saves[gameId].boxes[box].mons) as { index: number; name: string }[];
          if (from.slots.some(slot => slot.box === -1) && saves[from.gameId].party.length <= from.slots.length) return { ok: false, error: 'LAST_IN_PARTY' };
          if (!confirmed && from.gameId !== to.gameId) return { ok: true, asking: true, adapted: true, warnings: [{ code: 'MOVES', detail: 'Surf' }] };
          const placed = from.slots.map(slot => {
            const source = list(from.gameId, slot.box);
            const [moved] = source.splice(source.findIndex(entry => entry.index === slot.index), 1);
            const target = list(to.gameId, to.box);
            moved.index = to.box === -1 ? target.length : to.index >= 0 ? to.index : 0;
            while (target.some(entry => entry.index === moved.index)) moved.index += 1;
            target.push(moved);
            return { name: moved.name, box: to.box, index: moved.index };
          });
          return { ok: true, placed, adapted: false, warnings: [], boxes: structuredClone({ [from.gameId]: saves[from.gameId], [to.gameId]: saves[to.gameId] }) };
        },
      },
    });
  });
  await page.goto('/');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('mostra o card do treinador só nos jogos com save', async ({ page }) => {
  await expect(page.getByTestId('trainer-card')).toContainText('May');
  await expect(page.getByTestId('trainer-card')).toContainText('45:04');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('trainer-card')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Usar um save que já tenho' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.stage-logo')).toHaveCount(1);
});

test('manda um Pokémon para o outro jogo pelo teclado', async ({ page }) => {
  await page.getByRole('tab', { name: 'Bank' }).click();
  const left = page.getByTestId('bank-0');
  // Começa no jogo escolhido; sobe até o nome e troca.
  await expect(left).toContainText('Pokémon Emerald');
  await expect(page.getByTestId('bank-1')).toContainText('Caixas do launcher');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(left).toContainText('Pokémon FireRed');
  // A equipe fica sempre à vista, abaixo da caixa.
  await expect(left).toContainText('BOX1');
  await expect(page.getByTestId('party-0').getByRole('button', { name: 'Charizard 30' })).toBeVisible();
  // Último da equipe: recusado, com o motivo.
  await page.getByTestId('party-0').getByRole('button', { name: 'Charizard 30' }).click();
  await page.getByRole('menuitem', { name: 'Mover para BOX1' }).click();
  await expect(page.getByRole('status')).toContainText('pelo menos um Pokémon');
  // Menu de opções do Pikachu: mandar para o outro lado.
  for (let step = 0; step < 5; step += 1) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toContainText('Mover para a equipe');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Mover Pikachu para Caixas do launcher?');
  await expect(page.getByRole('dialog')).toContainText('Golpes que ele esquece: Surf.');
  await page.keyboard.press('Escape'); // desiste
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Mover para Caixas do launcher' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('Pikachu agora está em Caixas do launcher');
  await expect(page.getByTestId('bank-1').getByRole('button', { name: 'Pikachu 30' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'Pikachu 30' })).toBeHidden();
  // Esc não sai do Bank: era fácil sair sem querer.
  await page.keyboard.press('Escape');
  await expect(left).toBeVisible();
});

test('G passa ao próximo jogo no lado em uso do Bank', async ({ page }) => {
  await page.keyboard.press('B');
  await page.keyboard.press('B');
  const name = page.getByTestId('bank-0').locator('[data-row="game"] strong');
  await expect(name).toHaveText('Pokémon Emerald');
  await page.keyboard.press('g');
  await expect(name).toHaveText('Pokémon FireRed');
  await page.keyboard.press('G');
  await expect(name).toHaveText('Pokémon Emerald');
});

test('mostra a National Pokédex e filtra os que faltam', async ({ page }) => {
  await page.getByRole('tab', { name: 'Pokédex' }).click();
  await expect(page.getByTestId('dex-count')).toHaveText('1/2');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('dex-entry')).toContainText('#25 Pikachu');
  await expect(page.getByTestId('dex-entry')).toContainText('FireRed');
  // Filtros: sobe até a barra, abre "Mostrar" e escolhe os que faltam.
  await page.keyboard.press('ArrowUp');
  for (let step = 0; step < 2; step += 1) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toContainText('Nunca vistos');
  for (let step = 0; step < 3; step += 1) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dex-entry')).toContainText('#6 Charizard');
  // Pokédex de um jogo: a primeira com save é a do FireRed ou Emerald.
  await page.locator('[data-filter="scope"]').click();
  await page.getByRole('option', { name: 'Pokémon FireRed' }).click();
  await expect(page.getByRole('heading', { name: 'Pokémon FireRed' })).toBeVisible();
  await expect(page.getByTestId('dex')).toContainText('2 vistos');
  await page.locator('[data-filter="type"]').click();
  await page.getByRole('option', { name: 'Fogo' }).click();
  await expect(page.locator('.dex-grid li')).toHaveCount(1);
  await expect(page.getByTestId('dex-entry')).toContainText('Visto, falta capturar');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape'); // limpa os filtros
  await expect(page.locator('.dex-grid li')).toHaveCount(2);
  await page.keyboard.press('Escape'); // e fica na Pokédex
  await expect(page.getByTestId('dex')).toBeVisible();
});

test('Bank: WASD e analógico direito trocam jogo e caixa; C abre as opções e V manda para o outro lado', async ({ page }) => {
  await page.evaluate(() => {
    const pad = { index: 0, id: 'Xbox 360 Controller', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    (window as unknown as { pad: typeof pad }).pad = pad;
  });
  await page.getByRole('tab', { name: 'Bank' }).click();
  const left = page.getByTestId('bank-0');
  const name = left.locator('[data-row="game"] strong');
  await expect(name).toHaveText('Pokémon Emerald');
  await page.keyboard.press('s');
  await expect(name).toHaveText('Pokémon FireRed');
  await page.keyboard.press('w');
  await expect(name).toHaveText('Pokémon Emerald');
  // Um toque no analógico vale um passo.
  const flick = async (axis: number, value: number) => {
    for (const at of [value, 0]) {
      await page.evaluate(([index, tilt]) => { (window as unknown as { pad: { axes: number[] } }).pad.axes[index] = tilt; }, [axis, at]);
      await page.waitForTimeout(80);
    }
  };
  await flick(3, 1);
  await expect(name).toHaveText('Pokémon FireRed');
  await flick(3, -1);
  await expect(name).toHaveText('Pokémon Emerald');
  await flick(2, 1);
  await expect(left).toContainText('BOX2');
  await flick(2, -1);
  await expect(left).toContainText('BOX1');
  await page.keyboard.press('s'); // o FireRed tem Pokémon na caixa
  await expect(page.locator('[data-slot="0:grid:0"]')).toHaveAttribute('aria-label', 'Pikachu 30');
  await page.keyboard.press('c');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('c');
  await expect(page.getByRole('menu')).toBeHidden();
  const calls = () => page.evaluate(() => (window as unknown as { calls: unknown[] }).calls.length);
  const before = await calls();
  await page.keyboard.press('v');
  await expect.poll(calls).toBe(before + 1);
});

test('arrasta com o mouse, seleciona vários e troca de caixa', async ({ page }) => {
  await page.getByRole('tab', { name: 'Bank' }).click();
  const left = page.getByTestId('bank-0');
  await left.locator('[data-row="game"]').getByRole('button', { name: 'Próximo' }).click();
  await expect(left).toContainText('Pokémon FireRed');
  const drag = async (from: string, to: string) => {
    const [a, b] = await Promise.all([page.locator(from).boundingBox(), page.locator(to).boundingBox()]);
    await page.mouse.move(a!.x + a!.width / 2, a!.y + a!.height / 2);
    await page.mouse.down();
    await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2, { steps: 6 });
    await expect(page.locator('.bank-ghost')).toBeVisible();
    await page.mouse.up();
  };
  // Da caixa para a equipe.
  await drag('[data-slot="0:grid:1"]', '[data-slot="0:party:3"]');
  await expect(page.getByTestId('party-0').getByRole('button', { name: 'Pidgey 30' })).toBeVisible();
  await expect(page.getByRole('menu')).toBeHidden();
  // De volta, para uma casa vazia qualquer.
  await drag('[data-slot="0:party:1"]', '[data-slot="0:grid:20"]');
  await expect(page.locator('[data-slot="0:grid:20"]')).toHaveAttribute('aria-label', 'Pidgey 30');
  // Solto fora das caixas: nada muda.
  const calls = await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls.length);
  await drag('[data-slot="0:grid:20"]', 'nav.view-tabs');
  expect(await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls.length)).toBe(calls);
  // A legenda funciona com o mouse; numa casa vazia ela explica o que falta.
  const mark = page.getByTestId('hints').getByRole('button', { name: /selecionar/i });
  await page.locator('[data-slot="0:grid:25"]').click();
  await mark.click();
  await expect(page.getByRole('status')).toContainText('vazia');
  // Seleciona o primeiro pela legenda e o segundo só clicando; leva os dois para a outra caixa, com o teclado.
  await page.locator('[data-slot="0:grid:20"]').click();
  await page.keyboard.press('Escape');
  await mark.click();
  await page.locator('[data-slot="0:grid:0"]').click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByRole('status')).toContainText('Selecionados: 2');
  await page.keyboard.press('z');
  await page.keyboard.press('d');
  await expect(left).toContainText('BOX2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('2 Pokémon agora estão em');
  await expect(left.getByRole('button', { name: 'Pikachu 30' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'Pidgey 30' })).toBeVisible();
});

test('Esc na tela inicial pergunta antes de fechar', async ({ page }) => {
  await page.reload();
  const ask = page.getByRole('dialog');
  await expect(page.getByTestId('library')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await page.keyboard.press('Escape');
  await ask.getByRole('button').first().click();
  expect(await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls)).toEqual(['quit']);
});

test('muda o tamanho da interface pelo teclado e pelas configurações', async ({ page }) => {
  const size = (percent: number) => expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)))
    .toBeCloseTo(((page.viewportSize()?.width ?? 0) / 150) * (percent / 100), 0);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.keyboard.press('Control+=');
  await page.keyboard.press('Control+=');
  await size(120);
  await page.keyboard.press('Control+-');
  await size(110);
  await page.keyboard.press('Control+0');
  await size(100);
});

test('mapa: viaja, visita um lugar, lembra dele e abre o jogo certo', async ({ page }) => {
  const map = page.getByTestId('map');
  await page.keyboard.press('b');
  await expect(map).toHaveAttribute('data-region', 'hoenn'); // o jogo escolhido é o Emerald
  await expect(page.locator('.world-pin[data-region=hoenn]')).toHaveAttribute('data-unvisited', 'false');
  await expect(page.locator('.world-pin[data-region=galar]')).toHaveAttribute('data-unvisited', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(map).toHaveAttribute('data-region', 'kanto');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('map-sheet')).toContainText('Lugares vistos neste mapa: 0/20');
  await expect(page.locator('.world-sheet .card').nth(2)).toContainText('Continuar'); // só o FireRed tem save
  await expect(page.locator('.world-sheet .card').first()).toContainText('Não adicionado');
  // As equipes dos dois saves passeiam, cada uma na sua região; um clique mostra o nome, sem sair dali.
  const team = page.getByTestId('map-walkers');
  await expect(team.getByRole('button')).toHaveCount(2);
  await expect(page.getByTestId('map-sheet')).toContainText('Passeando: equipe de FireRed');
  await expect(team.locator('[data-habitat="air"]')).toHaveCount(1);
  await team.getByRole('button', { name: 'Charizard' }).click();
  await expect(team.getByRole('button', { name: 'Charizard' }).getByText('Nv. 30')).toBeVisible();
  await expect(map).toHaveAttribute('data-zoomed', 'true');
  await page.keyboard.press('a'); // A e D trocam o jogo da lista
  await team.getByRole('button', { name: 'Charizard' }).click(); // e escolhe o jogo dele na lista
  await expect(page.locator('.world-sheet .card').nth(2)).toHaveClass(/is-active/);
  await page.keyboard.press('a'); // o Yellow não tem save: as equipes continuam lá
  await page.keyboard.press('d');
  await expect(team).toBeVisible();
  await page.keyboard.press('ArrowRight'); // as setas vão à cidade mais perto daquele lado, começando pela do meio
  await expect(page.getByTestId('map-tale')).toContainText('Celadon');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('map-tale')).toContainText('Silph Co.');
  await expect(page.locator('.world-spot.is-active')).toContainText('Silph Co.');
  await expect(page.getByTestId('map-sheet')).toContainText('Lugares vistos neste mapa: 2/20');
  await page.getByTestId('map-tale').click(); // o cartão leva ao próximo lugar
  await expect(page.getByTestId('map-sheet')).toContainText('Lugares vistos neste mapa: 3/20');
  // Esc sai da região, mas não da aba.
  await page.keyboard.press('Escape');
  await expect(map).toHaveAttribute('data-zoomed', 'false');
  await page.keyboard.press('Escape');
  await expect(map).toBeVisible();
  await page.keyboard.press('e');
  await expect(map).toBeHidden();
  // Voltando, o lugar continua visitado, e o Enter leva ao jogo.
  await page.keyboard.press('q');
  // Um clique no desenho de uma ilha basta (a primeira ela divide com Johto); a lista já vem no FireRed, o único com save.
  await page.locator('.world-lands [data-region=kanto] > path').nth(1).click();
  await expect(map).toHaveAttribute('data-region', 'kanto');
  await expect(page.getByTestId('map-sheet')).toContainText('Lugares vistos neste mapa: 3/20');
  // Um clique numa ilha distante vai até ela.
  await page.keyboard.press('Escape');
  await page.locator('.world-lands [data-region=paldea] > path').last().click();
  await expect(page.getByTestId('map-tale')).toContainText('Academia Blueberry');
  // Sair da aba e voltar deixa a pessoa na mesma região.
  await page.keyboard.press('e');
  await page.keyboard.press('q');
  await expect(map).toHaveAttribute('data-region', 'paldea');
  await page.keyboard.press('Escape');
  await page.locator('.world-lands [data-region=kanto] > path').nth(1).click();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('details')).toContainText('Pokémon FireRed');
});

test('caixa corrida do Let’s Go: o analógico direito avança de página, e quem está na mão aparece por cima da equipe', async ({ page }) => {
  await page.addInitScript(() => {
    const mons = Array.from({ length: 240 }, (_, index) => ({ index, species: index % 151 + 1, name: `P${index}`, nickname: `P${index}`, level: 30, shiny: false, egg: false, item: null, trainer: 'Zé' }));
    const save = { generation: 7, trainer: 'Zé', trainerId: '000001', playTime: '1:00', money: 1, badges: null, caught: 1, seen: 1, party: mons.slice(0, 1), stored: 240, currentBox: 0, boxes: [{ name: 'Pokémon Box', size: 1000, mons }] };
    const empty = { boxes: [{ name: '1', size: 30, mons: [] }] };
    const pad = { index: 0, id: 'Xbox 360 Controller', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    const target = window as unknown as { pad: typeof pad; launcher: Record<string, unknown> };
    target.pad = pad;
    target.launcher.trainers = async () => ({ 'lets-go-eevee': save });
    target.launcher.boxes = async ({ gameId }: { gameId: string }) => (gameId === 'launcher' ? empty : save);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Press Start' }).click();
  await page.getByRole('tab', { name: 'Bank' }).click();
  const left = page.getByTestId('bank-0');
  const grid = left.locator('.bank-grid');
  const active = async () => Number((await grid.locator('.is-active').getAttribute('aria-label'))!.slice(1).split(' ')[0]);
  await expect(left).toContainText('240/1000');
  await expect(grid.locator('.slot')).toHaveCount(246);
  // A equipe fica acima da caixa: subir da primeira linha já chega nela.
  await page.keyboard.press('ArrowUp');
  await expect(page.getByTestId('party-0').locator('.is-active')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await expect.poll(active).toBe(61);
  await expect(grid.locator('.is-active')).toBeInViewport({ ratio: 0.99 });

  // Segurando o analógico de lado: a seleção desce na mesma coluna, sempre à vista.
  const tilt = (value: number) => page.evaluate(y => { (window as unknown as { pad: { axes: number[] } }).pad.axes[2] = y; }, value);
  await tilt(0.8);
  await expect.poll(active).toBeGreaterThan(100);
  await tilt(0);
  const stopped = await active();
  expect(stopped % 6).toBe(1);
  await expect(grid.locator('.is-active')).toBeInViewport({ ratio: 0.99 });
  // Nas pontas, para na primeira casa.
  await tilt(-1);
  await expect.poll(active).toBe(0);
  await tilt(0);
  // Na primeira linha, o Pokémon na mão não pode ser cortado pela borda da caixa.
  await page.keyboard.press('z');
  const hand = page.locator('.bank-ghost .bank-hand');
  await expect(hand).toBeInViewport({ ratio: 1 });
  expect(await hand.evaluate(element => element.closest('.bank-grid'))).toBeNull();
  await page.screenshot({ path: 'test-results/caixa-corrida.png' });
});

test('cheats ligados: edita um Pokémon na ficha e cria outro numa casa vazia', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pokemon-collection.settings.v1', JSON.stringify({ schemaVersion: 1, cheats: { all: true, games: {} } }));
    type Draft = { species: number; level: number; shiny: boolean; nickname: string };
    const target = window as unknown as { calls: { op?: string }[]; launcher: Record<string, unknown> };
    const names: Record<number, string> = { 25: 'Pikachu', 94: 'Gengar', 257: 'Blaziken' };
    const open = (draft: string) => {
      const now = JSON.parse(draft) as Draft;
      return {
        ok: true, draft, fields: ['species', 'nickname', 'level', 'moves', 'ivs', 'evs', 'trainer', 'shiny'], form: 0, formName: null, nicknamed: false, nature: 0, item: 0, ball: 4, evMax: 252, evTotal: 510, nameMax: 10,
        legal: !now.shiny, problems: now.shiny ? ['Shiny'] : [],
        mon: { index: 0, name: names[now.species], egg: false, item: null, trainer: 'May', types: [9], moves: [{ id: 1, name: 'Pound', type: 0, pp: 35, maxPp: 35 }], ...now,
          sheet: { stats: [100, 50, 50, 50, 50, 50], up: null, down: null, ivs: [1, 2, 3, 4, 5, 6], evs: [0, 0, 0, 0, 0, 0], ivMax: 31, evKind: 'EV', format: 3, ball: 'Poké Ball' } },
      };
    };
    target.launcher.editPokemon = async ({ species, draft, changes }: { species: number; draft?: string; changes: { op: string; value?: number; text?: string }[] }) => {
      target.calls.push(...changes);
      const now = (draft ? JSON.parse(draft) : { species, level: 48, shiny: false, nickname: names[species] }) as Draft;
      for (const { op, value, text } of changes) {
        if (op === 'level') now.level = value!;
        if (op === 'shiny') now.shiny = value === 1;
        if (op === 'species') { now.species = value!; now.nickname = names[value!]; }
        if (op === 'nickname') now.nickname = text!;
      }
      return open(JSON.stringify(now));
    };
    target.launcher.pokemonChoices = async () => ({ ok: true, choices: [25, 94].map(id => ({ id, name: names[id], types: [12], note: null, ok: true, up: null, down: null })) });
    target.launcher.keepPokemon = async (request: { box: number; index: number }) => { target.calls.push({ ...request, op: 'keep' }); return { ok: true, placed: [{ name: '', box: request.box, index: request.index }] }; };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Press Start' }).click();
  await page.getByRole('tab', { name: 'Bank' }).click();
  const editor = page.getByTestId('mon-editor');
  const ops = () => page.evaluate(() => (window as unknown as { calls: { op?: string }[] }).calls.map(call => call.op));

  // Na equipe: Editar está no menu. Os cartões do Rápido valem juntos, e o aviso só avisa.
  await page.getByTestId('party-0').locator('.slot').first().click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  await expect(editor).toContainText('Blaziken');
  await page.keyboard.press('Enter');
  await page.locator('[data-quick=shiny]').click();
  await expect(editor.locator('h3')).toContainText('100');
  await expect(page.getByTestId('editor-legal')).toContainText('o brilho');
  // Q e E passam as páginas do editor, sem sair do Bank.
  await page.keyboard.press('e');
  await expect(editor).toHaveAttribute('data-page', 'general');
  await page.locator('[data-field=nickname]').click();
  await page.keyboard.type('Zeca');
  await page.keyboard.press('Enter');
  await expect(editor.locator('h3')).toContainText('Zeca');
  // Sair com mudanças pergunta antes; "Continuar editando" vem escolhido.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('ask')).toContainText('Sair sem guardar?');
  await page.keyboard.press('Enter');
  await expect(editor.locator('h3')).toContainText('Zeca');
  await page.keyboard.press('v');
  await expect(editor).toHaveCount(0);
  await expect(page.locator('.bank-status')).toContainText('Zeca foi guardado em Pokémon Emerald');
  expect((await ops()).at(-1)).toBe('keep');

  // Casa vazia: escolhe a espécie e cria.
  await page.getByTestId('bank-0').locator('.bank-grid .slot').nth(7).click();
  await expect(editor).toHaveAttribute('data-list', 'species');
  await page.keyboard.type('gen');
  await page.keyboard.press('Enter');
  await expect(editor.locator('h3')).toContainText('Gengar');
  await page.screenshot({ path: 'test-results/editor.png' });
  await page.getByRole('button', { name: /Criar$/ }).first().click();
  await expect(page.locator('.bank-status')).toContainText('Gengar foi criado em Pokémon Emerald');
});

test('Bank: renomeia a caixa, procura e solta um Pokémon', async ({ page }) => {
  await page.getByRole('tab', { name: 'Bank' }).click();
  const left = page.getByTestId('bank-0');
  await page.keyboard.press('s');
  await expect(left).toContainText('Pokémon FireRed');
  // Numa casa vazia, C abre as opções da caixa.
  await page.locator('[data-slot="0:grid:20"]').hover();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('c');
  await page.getByRole('menuitem', { name: 'Mudar o nome da caixa' }).click();
  for (let step = 0; step < 4; step += 1) await page.keyboard.press('Backspace');
  await page.keyboard.type('Time');
  await page.keyboard.press('Enter');
  await expect(left).toContainText('Time');
  // Procura pela espécie: quem combina fica aceso, e os outros, apagados.
  await page.keyboard.press('f');
  await page.locator('[data-field=species]').click();
  await page.keyboard.type('pid');
  await page.keyboard.press('Enter');
  await page.keyboard.press('v');
  await expect(page.locator('[data-slot="0:grid:1"]')).toHaveClass(/is-found/);
  await expect(page.locator('[data-slot="0:grid:0"]')).toHaveClass(/is-faded/);
  await expect(page.getByRole('status')).toContainText('Encontrados: 1 · caixas: 1');
  // Escolher um dos encontrados marca a casa também à vista.
  const found = page.locator('[data-slot="0:grid:1"]');
  await page.locator('[data-slot="0:grid:20"]').hover();
  const frame = () => found.evaluate(slot => getComputedStyle(slot).boxShadow);
  await found.click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('x');
  await page.keyboard.press('ArrowDown');
  await expect(found).toHaveClass(/is-found.*is-selected|is-selected.*is-found/);
  await expect(found).not.toHaveClass(/is-active/);
  const marked = await frame();
  await page.keyboard.press('Escape'); // larga a seleção, e a busca continua
  await expect(found).toHaveClass(/is-found/);
  await expect(found).not.toHaveClass(/is-selected/);
  await expect.poll(frame).not.toBe(marked);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(page.locator('.is-faded')).toHaveCount(0);
  // Soltar pergunta antes, com "Cancelar" escolhido.
  await page.keyboard.press('c');
  await page.getByRole('menuitem', { name: 'Soltar' }).click();
  await expect(page.getByTestId('ask')).toContainText('Soltar Pidgey?');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-slot="0:grid:1"]')).toHaveAttribute('aria-label', 'Pidgey 30');
  await page.keyboard.press('c');
  await page.getByRole('menuitem', { name: 'Soltar' }).click();
  await page.getByTestId('ask').getByRole('button', { name: 'Soltar' }).click();
  await expect(page.getByRole('status')).toContainText('Pidgey foi solto');
  await expect(left.getByRole('button', { name: 'Pidgey 30' })).toBeHidden();
});

test('Pokédex: ficha rolada pelo teclado, brilhante e filtro mantido ao trocar de jogo', async ({ page }) => {
  await page.getByRole('tab', { name: 'Pokédex' }).click();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dex-entry')).toHaveAttribute('data-reading', 'true');
  await expect(page.locator('.hints').last()).toContainText('Mudar a forma');
  await page.keyboard.press('ArrowRight'); // o brilhante vem logo depois da forma comum
  await expect(page.getByTestId('dex-forms')).toContainText('Brilhante');
  await page.keyboard.press('ArrowDown'); // rola a ficha, sem trocar de Pokémon
  await expect(page.getByTestId('dex-entry')).toContainText('#6 Charizard');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dex-entry')).not.toHaveAttribute('data-reading', 'true');
  await page.locator('[data-filter="type"]').click();
  await page.getByRole('option', { name: 'Fogo' }).click();
  await expect(page.locator('.dex-grid li')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('d');
  await expect(page.getByTestId('dex').getByRole('heading', { level: 2 })).not.toContainText('National');
  await expect(page.locator('.dex-grid li')).toHaveCount(1);
});
