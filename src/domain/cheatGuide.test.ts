import { createRequire } from 'node:module';
import { expect, test } from 'vitest';
import { cheatsFor } from '../player/cheats';
import { cheatsIn, CHEAT_GUIDE } from './cheatGuide';
import { isTextKey } from './i18n';

const { cheatsOf } = createRequire(import.meta.url)('../../electron/fulldex-options.cjs');
const ids = (list: { id: string }[]) => [...new Set(list.map(cheat => cheat.id))].sort();
const own = (gameId: string) => cheatsIn(gameId).filter(id => id !== 'bag' && id !== 'editor').sort();

test('o guia diz os mesmos cheats que cada jogo tem', () => {
  for (const id of ['red', 'yellow', 'gold', 'crystal']) expect(own(id), id).toEqual([...cheatsFor(id)].sort());
  for (const id of ['red', 'yellow', 'gold', 'crystal', 'emerald', 'firered']) expect(own(id), id).toEqual(ids(cheatsOf('gba', id)));
  const codes = { diamond: 'ADAE', pearl: 'APAE', platinum: 'CPUE', heartgold: 'IPKE', soulsilver: 'IPGE', black: 'IRBO', white: 'IRAO', black2: 'IREO', white2: 'IRDO' };
  for (const [id, code] of Object.entries(codes)) expect(own(id), id).toEqual(ids(cheatsOf('ds', id, code)));
});

test('todo cheat do guia tem nome e explicação', () => {
  for (const { id, what } of CHEAT_GUIDE) {
    expect(isTextKey(`cheat_${id}`), id).toBe(true);
    expect(what.every(text => text.length > 5), id).toBe(true);
  }
});
