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
      firered: save('Zé', [mon(0, 6, 'Charizard')], [mon(0, 25, 'Pikachu')]),
      emerald: save('May', [mon(0, 257, 'Blaziken')], []),
    };
    const calls: unknown[] = [];
    Object.assign(window, {
      calls,
      launcher: {
        resumable: async () => [], onPrepareProgress: () => () => {}, listMusic: async () => [], onGameClosed: () => () => {}, applyWindow: async () => true,
        library: async () => ({ engines: [], roms: { emerald: 'C:\\e.gba' } }),
        trainers: async () => { const { launcher: _, ...games } = structuredClone(saves); return games; },
        boxes: async ({ gameId }: { gameId: string }) => structuredClone(saves[gameId]),
        dex: async () => ({ species: [{ species: 6, name: 'Charizard' }, { species: 25, name: 'Pikachu' }], registered: [25], caught: { firered: [25] } }),
        guide: async () => ({}),
        movePokemon: async (request: { dryRun: boolean; from: { gameId: string; box: number; index: number }; to: { gameId: string } }) => {
          calls.push(request);
          if (request.from.box === -1) return { ok: false, error: 'LAST_IN_PARTY' };
          if (request.dryRun) return { ok: true, name: 'Pikachu', box: 0, index: 0, adapted: true, warnings: [{ code: 'MOVES', detail: 'Surf' }] };
          const [moved] = saves[request.from.gameId].boxes[request.from.box].mons.splice(0, 1);
          saves[request.to.gameId].boxes[0].mons.push(moved);
          return { ok: true, name: 'Pikachu', box: 0, index: 0 };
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
  await expect(left.getByRole('button', { name: 'Charizard 30' })).toBeVisible();
  // Último da equipe: recusado, com o motivo.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('pelo menos um Pokémon');
  // Sobe até a caixa, troca para a BOX1 e desce.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect(left).toContainText('BOX1');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Mandar Pikachu para Caixas do launcher?');
  await expect(page.getByRole('dialog')).toContainText('Golpes que ele esquece: Surf.');
  await page.keyboard.press('Escape'); // desiste
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: /mandar para Caixas do launcher/ }).click(); // o aviso também é clicável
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
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dex-entry')).toContainText('#6 Charizard');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('details')).toBeVisible();
});
