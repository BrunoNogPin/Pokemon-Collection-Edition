import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { itemIcon } from './items';

describe('ícones dos itens', () => {
  it('acham o arquivo pelos nomes que os jogos usam', () => {
    const names = ['Potion', 'PP Up', 'Poké Ball', 'Master Ball', 'TM01', 'HM07 (G4)', 'BlackGlasses', 'TinyMushroom', 'X Defend', 'X Special', 'Cheri Berry', 'S.S. Ticket', 'S.S. Ticket (HG/SS)',
      'King’s Rock', 'Exp. Share', 'Guard Spec.', 'Itemfinder', 'Vs. Recorder', 'Parlyz Heal', 'Bicycle', 'Thunder Stone', 'Card Key (HG/SS)', 'Max Revive', 'Leftovers', 'Bug Gem', 'Draco Plate', 'Red Shard', 'Plume Fossil', 'Upgrade', 'Secret Key', 'Bike', 'Rose Incense', 'Black Flute', 'Rainbow Feather', 'Silver Feather'];
    expect(names.filter(name => !existsSync(`public/items/${itemIcon(name)}.png`))).toEqual([]);
  });
});
