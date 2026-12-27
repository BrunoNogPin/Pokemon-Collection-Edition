import { expect, test, type Page } from '@playwright/test';

/** Menu de pausa dos jogos nativos, com uma mochila de dois itens que a pessoa tem e um que ela não tem. */
async function openPause(page: Page) {
  await page.addInitScript(() => {
    const given: unknown[] = [];
    const mon = (index: number, gender: number) => ({ index, species: 81, name: 'Magnemite', nickname: `M${index}`, level: 100, gender, shiny: false, egg: false, item: null, trainer: 'Zé', hp: 50, maxHp: 90 });
    const bag = [{ type: 'Items', items: [{ name: 'Potion', count: 3, id: 13, max: 99 }, { name: 'Zinc', count: 0, id: 70, max: 99 }, { name: 'Antidote', count: 0, id: 14, max: 99 }] }];
    const companion = { live: true, party: [mon(0, 0), mon(1, 2)], boxes: [], bag, caught: [], seen: [], badges: null, money: 1 };
    const opened = { fast: false, volume: 50, hasState: false, options: [{ id: 'fps_overlay', page: 'advanced', values: ['0', '1'], value: '0' }], cheats: [], controls: null, changed: false, keep: true, fullscreen: true };
    Object.assign(window, {
      given,
      overlay: {
        info: async () => ({ title: 'Pokémon Emerald', gameId: 'emerald', engine: 'gba', language: 'pt-BR', cheats: true }),
        guide: async () => null, companion: async () => companion, act: () => {},
        give: async (items: unknown) => { given.push(items); return { ok: true, changed: 1, full: 0 }; },
        onOpen: (listener: (state: unknown) => void) => { window.setTimeout(() => listener(opened), 50); return () => {}; },
        onBusy: () => () => {}, onControls: () => () => {}, onFullscreen: () => () => {},
      },
    });
  });
  await page.goto('/player.html#overlay');
}

test('pausa: em Configurações a seleção vai às categorias, depois às opções, e volta na mesma ordem', async ({ page }) => {
  await openPause(page);
  await page.getByText('Configurações').first().click();
  const cards = page.locator('.menu-side .is-active');
  const rows = page.locator('.menu-content .row.is-active');
  await expect(cards).toHaveCount(1);
  await expect(rows).toHaveCount(0);
  await page.keyboard.press('ArrowDown'); // outra categoria
  await expect(rows).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(rows).toHaveCount(0);
  await expect(page.locator('.menu')).not.toHaveAttribute('data-page', 'main');
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).toHaveAttribute('data-page', 'main');
});

test('pausa: sem gênero, a barra de vida e o nível ficam no mesmo lugar', async ({ page }) => {
  await openPause(page);
  const place = async (index: number) => page.locator('.card').nth(index).evaluate(card => {
    const from = card.getBoundingClientRect().left;
    return [...card.children].map(part => { const { left, width } = part.getBoundingClientRect(); return [Math.round(left - from), Math.round(width)]; });
  });
  await expect(page.locator('.card').nth(1)).toBeVisible();
  expect(await place(1)).toEqual(await place(0));
});

test('mochila com cheats: inclui um item que falta e escolhe a quantidade de uma vez', async ({ page }) => {
  await openPause(page);
  const given = () => page.evaluate(() => (window as unknown as { given: unknown[] }).given);
  await page.getByText('Mochila').first().click();
  const bag = page.getByTestId('bag');
  await expect(bag.locator('.bag-items .row')).toHaveCount(2); // incluir e Potion
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('picker')).toBeVisible();
  await page.keyboard.type('zi');
  await expect(page.getByTestId('picker').locator('.row')).toHaveText(['Zinc']);
  await page.keyboard.press('Enter');
  await page.keyboard.type('42');
  await expect(page.getByTestId('amount').locator('.amount')).toHaveAttribute('data-value', '42');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(bag.locator('.bag-items .row.is-active')).toHaveText('Zinc×52');
  await expect.poll(given).toEqual([[{ type: 'Items', id: 70, count: 52 }]]);
});
