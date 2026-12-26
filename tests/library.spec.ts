import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/');
});

test('apresentação de abertura avança até a tela de Start e abre a biblioteca', async ({ page }) => {
  await expect(page.getByTestId('intro')).toBeVisible();
  await expect(page.getByTestId('intro')).toBeVisible();
  for (let step = 0; step < 3; step++) await page.keyboard.press('Escape');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('details')).toContainText('Pokémon Red');
});

test('navega entre lançamentos e versões pelo teclado', async ({ page }) => {
  const saved = JSON.stringify({
    schemaVersion: 1,
    selection: { groupId: 'rel-red-green-blue', versions: {} },
    preferences: { reducedMotion: true, skipIntro: true },
  });
  await page.addInitScript(value => localStorage.setItem('pokemon-collection.visual.v1', value), saved);
  await page.reload();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('details')).toContainText('Pokémon Green');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('details')).toContainText('Pokémon Yellow');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('details')).toContainText('Pokémon Gold');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('details')).toContainText('Pokémon Yellow');
});

test('alterna entre Jogos, Mapa e Bank pelo atalho B', async ({ page }) => {
  const saved = JSON.stringify({
    schemaVersion: 1,
    selection: { groupId: 'rel-red-green-blue', versions: {} },
    preferences: { reducedMotion: true, skipIntro: true },
  });
  await page.addInitScript(value => localStorage.setItem('pokemon-collection.visual.v1', value), saved);
  await page.reload();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('bank')).toBeHidden();
  await page.keyboard.press('b');
  await expect(page.getByTestId('map')).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.getByTestId('bank')).toBeVisible();
  await page.getByRole('tab', { name: 'Jogos', exact: true }).click();
  await expect(page.getByTestId('details')).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.getByTestId('map')).toBeVisible();
});

test('abre as configurações pelo F1 e persiste a escolha', async ({ page }) => {
  const saved = JSON.stringify({
    schemaVersion: 1,
    selection: { groupId: 'rel-red-green-blue', versions: {} },
    preferences: { reducedMotion: true, skipIntro: true },
  });
  await page.addInitScript(value => localStorage.setItem('pokemon-collection.visual.v1', value), saved);
  await page.reload();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
  await page.keyboard.press('F1');
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('settings')).toContainText('Meus jogos');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings')).toBeHidden();
  // Créditos abrem pela tecla C e fecham com Esc.
  await page.keyboard.press('c');
  await expect(page.getByTestId('credits')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('credits')).toBeHidden();
});

test('troca o idioma na hora', async ({ page }) => {
  await expect(page.getByTestId('intro')).toBeVisible();
  for (let step = 0; step < 3; step++) await page.keyboard.press('Escape');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
  await page.keyboard.press('F1');
  await page.locator('[data-item=language]').click();
  await page.locator('[data-item=ja]').click();
  await expect(page.getByTestId('settings')).toContainText('言語');
  await page.locator('[data-item=es]').click();
  await expect(page.getByTestId('settings')).toContainText('Volver');
  await page.locator('[data-item=en]').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('details')).toContainText('In the Kanto region');
});

test('preserva a última seleção ao recarregar', async ({ page }) => {
  const saved = JSON.stringify({
    schemaVersion: 1,
    selection: { groupId: 'rel-ruby-sapphire', versions: { 'rel-ruby-sapphire': 'sapphire' } },
    preferences: { reducedMotion: true, skipIntro: true },
  });
  await page.addInitScript(value => localStorage.setItem('pokemon-collection.visual.v1', value), saved);
  await page.reload();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('details')).toContainText('Pokémon Sapphire');
});

test('controle: Start entra no launcher e navega nas Configurações', async ({ page }) => {
  await page.evaluate(() => {
    const press = (...pressed: number[]) => {
      const pad = { index: 1, id: 'Xbox 360 Controller', connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index) })) };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [null, pad] });
    };
    Object.assign(window, { press });
  });
  const tap = async (button: number) => {
    await page.evaluate(index => (window as unknown as { press: (index: number) => void }).press(index), button);
    await page.waitForTimeout(80);
    await page.evaluate(() => (window as unknown as { press: () => void }).press());
    await page.waitForTimeout(80);
  };
  await expect(page.getByTestId('intro')).toBeVisible();
  for (let step = 0; step < 3; step++) await page.keyboard.press('Escape');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await tap(9);
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('settings')).toBeHidden();
  await expect(page.getByTestId('hints')).toHaveAttribute('data-device', 'xbox');
  await tap(9);
  await expect(page.getByTestId('settings')).toBeVisible();
  for (let step = 0; step < 3; step++) await tap(13); // Idioma
  await tap(0);
  await expect(page.getByTestId('settings')).toHaveAttribute('data-page', 'language');
  await tap(13); // English
  await tap(0);
  await expect(page.getByTestId('settings')).toContainText('Language');
  await tap(1);
  await expect(page.getByTestId('settings')).toHaveAttribute('data-page', 'main');
  await tap(1);
  await expect(page.getByTestId('settings')).toBeHidden();
});

test('qualquer tecla ou botão passa cada tela da abertura', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    const pads = [{ index: 0, id: 'Xbox 360 Controller', connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }];
    Object.assign(window, { pads });
    Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => pads });
  });
  await page.goto('/');
  const intro = page.getByTestId('intro');
  await expect(intro).toHaveClass(/intro-developer/);
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(intro).toHaveClass(/intro-anniversary/);
  await page.keyboard.press('k');
  await expect(intro).toHaveClass(/intro-disclaimer/);
  const press = (pressed: boolean) => page.evaluate(value => { (window as never as { pads: { buttons: { pressed: boolean }[] }[] }).pads[0].buttons[6].pressed = value; }, pressed);
  await press(true);
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await press(false);
});

test('Enter nas Configurações da tela de Start não entra na biblioteca por trás', async ({ page }) => {
  await expect(page.getByTestId('intro')).toBeVisible();
  for (let step = 0; step < 3; step++) await page.keyboard.press('Escape');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('F1');
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('start-screen')).toBeVisible();
});
