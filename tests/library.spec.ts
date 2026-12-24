import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/');
});

test('apresentação de abertura avança até a tela de Start e abre a biblioteca', async ({ page }) => {
  await expect(page.getByTestId('intro')).toBeVisible();
  await page.getByRole('button', { name: /Pular/ }).click();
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

test('alterna entre Jogos e Bank pelo atalho B', async ({ page }) => {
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
  await expect(page.getByTestId('bank')).toBeVisible();
  await page.getByRole('button', { name: 'Jogos', exact: true }).click();
  await expect(page.getByTestId('details')).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.getByTestId('bank')).toBeVisible();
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
  await expect(page.getByTestId('settings')).toContainText('Motores de jogo');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings')).toBeHidden();
  // Créditos abrem pela tecla C e fecham com Esc.
  await page.keyboard.press('c');
  await expect(page.getByTestId('credits')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('credits')).toBeHidden();
});

test('troca o idioma na hora', async ({ page }) => {
  await page.getByRole('button', { name: /Pular/ }).click();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('library')).toBeVisible();
  await page.keyboard.press('F1');
  await page.getByTestId('language').selectOption('ja');
  await expect(page.getByTestId('settings')).toContainText('ゲームエンジン');
  await page.getByTestId('language').selectOption('es');
  await expect(page.getByTestId('settings')).toContainText('Motores de juego');
  await page.getByTestId('language').selectOption('en');
  await page.getByRole('button', { name: 'Close' }).click();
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