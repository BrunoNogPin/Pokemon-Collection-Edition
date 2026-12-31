import { expect, test } from '@playwright/test';

// Ponte de mentira: um lado só das trocas, com as mesmas respostas do processo principal.
const errors: string[] = [];
test.afterEach(() => { expect(errors.splice(0)).toEqual([]); });

test.beforeEach(async ({ page }) => {
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('pokemon-collection.visual.v1', JSON.stringify({
      schemaVersion: 1, selection: { groupId: 'rel-emerald', versions: {} }, preferences: { reducedMotion: true, skipIntro: true },
    }));
    const mon = (index: number, species: number, name: string, egg = false) => ({ index, species, name, nickname: name, level: 30, shiny: false, egg, item: null, trainer: 'Zé' });
    const boxes = { generation: 9, trainer: '', trainerId: '', playTime: '', money: 0, badges: 0, caught: 0, seen: 0, party: [], stored: 3, currentBox: 0,
      boxes: [{ name: 'BOX1', size: 30, mons: [] }, { name: 'BOX2', size: 30, mons: [mon(0, 25, 'Pikachu'), mon(1, 1, 'Ovo', true), mon(7, 6, 'Charizard')] }] };
    const view: Record<string, unknown> = { code: '1234567890123456', name: '', online: false, connected: false, friends: [], invites: [], calling: null, room: null, wonder: null, pending: [], history: [], notice: null,
      offers: [{ id: 'a', mon: { species: 6, level: 40, shiny: false }, want: { species: 6, minLevel: 50, shiny: false }, at: 2 }, { id: 'b', mon: { species: 6, level: 12, shiny: true }, want: { species: 25, minLevel: 10, shiny: false }, at: 1 }] };
    const calls: { action: string; options: Record<string, unknown> }[] = [];
    const listeners: ((event: unknown) => void)[] = [];
    Object.assign(window, {
      calls,
      change: (next: object) => { Object.assign(view, next); listeners.forEach(listener => listener({ kind: 'view', value: structuredClone(view) })); },
      notify: (notice: object) => listeners.forEach(listener => listener({ kind: 'notice', value: notice })),
      launcher: {
        resumable: async () => [], onPrepareProgress: () => () => {}, onAskLeave: () => () => {}, listMusic: async () => [], onGameClosed: () => () => {}, onFullscreen: () => () => {}, quit: async () => {}, applyWindow: async () => true, presence: async () => {},
        library: async () => ({ engines: [], roms: {} }), trainers: async () => ({}), guide: async () => ({}),
        boxes: async () => structuredClone(boxes),
        dex: async () => ({ species: [{ species: 6, name: 'Charizard', types: [9, 2], height: 170, weight: 905 }, { species: 25, name: 'Pikachu', types: [12], height: 40, weight: 60 }], registered: [], caught: {}, seen: {}, oldTypes: {} }),
        onTrade: (listener: (event: unknown) => void) => { listeners.push(listener); return () => listeners.splice(listeners.indexOf(listener), 1); },
        trade: async ({ action, options }: { action: string; options: Record<string, unknown> }) => {
          calls.push({ action, options });
          if (action === 'name') view.name = options.name;
          if (action === 'online') Object.assign(view, { online: options.on, connected: options.on });
          if (action === 'call') return { ok: false, error: 'BAD_CODE', view: structuredClone(view) };
          return { ok: true, error: null, view: structuredClone(view) };
        },
      },
    });
  });
  await page.goto('/');
  await page.keyboard.press('Enter');
  await page.getByRole('tab', { name: 'Trocas' }).click();
});

const sent = (page: import('@playwright/test').Page, action: string) => page.evaluate(name => (window as unknown as { calls: { action: string; options: unknown }[] }).calls.filter(call => call.action === name).map(call => call.options), action);
const connect = async (page: import('@playwright/test').Page) => {
  await page.keyboard.press('Enter');
  await page.keyboard.type('Zeca');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('trade-code')).toHaveText('1234-5678-9012-3456');
};

test('só conecta depois de explicar e de a pessoa escolher o nome', async ({ page }) => {
  await expect(page.getByTestId('trade')).toContainText('Não precisa de conta');
  expect(await sent(page, 'online')).toEqual([]);
  await connect(page);
  expect(await sent(page, 'name')).toEqual([{ name: 'Zeca' }]);
  expect(await sent(page, 'online')).toEqual([{ on: true }]);
});

test('diz o que há de errado com o código do amigo', async ({ page }) => {
  await connect(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('name-entry')).toContainText('16 números · 0/16');
  await page.keyboard.type('1-2a3');
  await expect(page.getByTestId('name-entry')).toContainText('3/16');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('O código tem 16 números.');
});

test('a troca surpresa abre na caixa que tem alguém e não aceita ovo', async ({ page }) => {
  await connect(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('trade')).toContainText('Caixa 2');
  await expect(page.getByRole('button', { name: 'Ovo' })).toBeDisabled();
  await page.keyboard.press('Enter');
  // Um clique só não manda ninguém embora.
  await expect(page.getByTestId('ask')).toContainText('Enviar Pikachu?');
  expect(await sent(page, 'wonder')).toEqual([]);
  await page.getByTestId('ask').getByRole('button', { name: 'Enviar' }).click();
  expect(await sent(page, 'wonder')).toEqual([{ slot: { box: 1, index: 0 } }]);
});

test('o GTS mostra primeiro o que dá para atender e só oferece quem serve', async ({ page }) => {
  await connect(page);
  await page.getByRole('button', { name: /^GTS/ }).click();
  const offers = page.locator('.trade-offers .row');
  await expect(offers.first()).toContainText('Você tem');
  await expect(offers.last()).toContainText('nível 50 ou mais');
  await offers.first().click();
  await expect(page.getByRole('button', { name: 'Charizard' })).toBeDisabled();
  await page.getByRole('button', { name: 'Pikachu' }).click();
  await page.getByTestId('ask').getByRole('button', { name: 'Trocar' }).click();
  expect(await sent(page, 'propose')).toEqual([{ id: 'b', slot: { box: 1, index: 0 } }]);
});

test('faz um pedido no GTS só pelo teclado', async ({ page }) => {
  await connect(page);
  await page.getByRole('button', { name: /^GTS/ }).click();
  await page.getByRole('button', { name: 'Pedir um Pokémon' }).click();
  await expect(page.getByRole('button', { name: 'Escolher o que oferecer' })).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.type('pika');
  await page.keyboard.press('Enter');
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter', 'Enter']) await page.keyboard.press(key);
  await expect.poll(() => sent(page, 'deposit')).toEqual([{ slot: { box: 1, index: 0 }, want: { species: 25, minLevel: 1, shiny: false } }]);
});

test('avisa fora da aba quando uma troca termina', async ({ page }) => {
  await page.getByRole('tab', { name: 'Jogos' }).click();
  await page.evaluate(() => (window as unknown as { notify: (notice: object) => void }).notify({ key: 'tradeDone', at: 1, mon: { species: 25, nickname: 'Pikachu', shiny: false }, sent: { species: 6, nickname: 'Charizard' }, place: 1 }));
  await expect(page.getByTestId('trade-note')).toContainText('Charizard foi embora e Pikachu chegou! Ele está na caixa 2');
});
