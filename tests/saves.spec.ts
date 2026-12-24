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
      generation: 3, trainer, trainerId: '00001', playTime: '45:04', money: 1000, badges: 8, caught: 23, seen: 50,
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
        resumable: async () => [], onPrepareProgress: () => () => {}, listMusic: async () => [], onGameClosed: () => () => {}, applyWindow: async () => true, setScale: (percent: number) => { calls.push({ scale: percent }); },
        library: async () => ({ engines: [], roms: { emerald: 'C:\\e.gba' } }),
        trainers: async () => { const { launcher: _, ...games } = structuredClone(saves); return games; },
        boxes: async ({ gameId }: { gameId: string }) => structuredClone(saves[gameId]),
        dex: async () => ({ species: [{ species: 6, name: 'Charizard', types: [9, 2], height: 170, weight: 905 }, { species: 25, name: 'Pikachu', types: [12], height: 40, weight: 60 }], registered: [25], caught: { firered: [25] }, seen: { firered: [6, 25] }, oldTypes: {} }),
        guide: async () => ({}),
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
  await page.keyboard.press('b');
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
  await page.getByRole('menuitem', { name: 'Guardar em BOX1' }).click();
  await expect(page.getByRole('status')).toContainText('pelo menos um Pokémon');
  // Menu de opções do Pikachu: mandar para o outro lado.
  for (let step = 0; step < 5; step += 1) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toContainText('Pôr na equipe');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Mandar Pikachu para Caixas do launcher?');
  await expect(page.getByRole('dialog')).toContainText('Golpes que ele esquece: Surf.');
  await page.keyboard.press('Escape'); // desiste
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Mandar para Caixas do launcher' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('Pikachu agora está em Caixas do launcher');
  await expect(page.getByTestId('bank-1').getByRole('button', { name: 'Pikachu 30' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'Pikachu 30' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('details')).toBeVisible();
});

test('mostra a Pokédex do launcher e filtra os que faltam', async ({ page }) => {
  await page.keyboard.press('p');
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
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('details')).toBeVisible();
});

test('arrasta com o mouse, marca vários e troca de caixa', async ({ page }) => {
  await page.keyboard.press('b');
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
  const mark = page.getByTestId('hints').getByRole('button', { name: /marcar/i });
  await page.locator('[data-slot="0:grid:25"]').click();
  await mark.click();
  await expect(page.getByRole('status')).toContainText('vazia');
  // Marca o primeiro pela legenda e o segundo só clicando; leva os dois para a outra caixa, com o teclado.
  await page.locator('[data-slot="0:grid:20"]').click();
  await page.keyboard.press('Escape');
  await mark.click();
  await page.locator('[data-slot="0:grid:0"]').click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByRole('status')).toContainText('2 marcado(s)');
  await page.keyboard.press('r');
  await page.keyboard.press('e');
  await expect(left).toContainText('BOX2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('2 Pokémon agora estão em');
  await expect(left.getByRole('button', { name: 'Pikachu 30' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'Pidgey 30' })).toBeVisible();
});

test('muda o tamanho da interface pelo teclado e pelas configurações', async ({ page }) => {
  const scales = () => page.evaluate(() => (window as unknown as { calls: { scale?: number }[] }).calls.flatMap(call => call.scale ?? []));
  await page.keyboard.press('Control+=');
  await page.keyboard.press('Control+=');
  await page.keyboard.press('Control+-');
  await expect.poll(async () => (await scales()).slice(-4)).toEqual([100, 110, 120, 110]);
  await page.keyboard.press('Control+0');
  await expect.poll(async () => (await scales()).at(-1)).toBe(100);
});
