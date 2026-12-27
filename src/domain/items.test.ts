import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { itemIcon, NO_ICON } from './items';

describe('ícones dos itens', () => {
  it('acham o arquivo pelos nomes que os jogos usam', () => {
    const names = ['Potion', 'PP Up', 'Poké Ball', 'Master Ball', 'TM01', 'HM07 (G4)', 'BlackGlasses', 'TinyMushroom', 'X Defend', 'X Special', 'Cheri Berry', 'S.S. Ticket', 'S.S. Ticket (HG/SS)',
      'King’s Rock', 'Exp. Share', 'Guard Spec.', 'Itemfinder', 'Vs. Recorder', 'Parlyz Heal', 'Bicycle', 'Thunder Stone', 'Card Key (HG/SS)', 'Max Revive', 'Leftovers', 'Bug Gem', 'Draco Plate', 'Red Shard', 'Plume Fossil', 'Upgrade', 'Secret Key', 'Bike', 'Rose Incense', 'Black Flute', 'Rainbow Feather', 'Silver Feather'];
    expect(names.filter(name => !existsSync(`public/items/${itemIcon(name)}.png`))).toEqual([]);
  });

  it('acham os itens que o pacote guarda por família e os de Scarlet, Violet e Legends: Z-A', () => {
    const names = ['Adamant Mint', 'Serious Mint', 'Health Feather', 'Silk Scarf', 'Fire Memory', 'Pink Petal', 'Growth Mulch', 'Red Apricorn', 'Pnk Apricorn', 'Exp. Candy XL', 'Rare Candy', 'Pikachu Candy', 'Health Candy L',
      'Flower Mail', 'PSNCureBerry', 'Gold Berry', 'Rotom Bike', '★And458', 'Charizardite X', 'Dragoninite', 'Lucarionite Z', 'Hyper Sitrus Berry', 'Fairy Feather', 'Canari Bread'];
    expect(names.filter(name => !existsSync(`public/items/${itemIcon(name)}.png`))).toEqual([]);
    expect(existsSync(`public/items/${NO_ICON}.png`)).toBe(true);
  });

  it('todo Pokémon tem ícone, comum e brilhante', () => {
    const species = Array.from({ length: 1025 }, (_, i) => i + 1);
    const [common, shiny] = ['public/sprites', 'public/sprites/shiny'].map(folder => new Set(readdirSync(folder)));
    expect(species.filter(n => !common.has(`${n}.webp`) || !shiny.has(`${n}.webp`))).toEqual([]);
  });
});
