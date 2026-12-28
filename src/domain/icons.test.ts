import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import forms from './formIcons.json';
import { GLIDERS, walkerIcon } from './habitat';
import { iconName } from './icons';

describe('ícones dos Pokémon', () => {
  it('cada forma da lista tem arquivo, comum e brilhante, e nenhum arquivo fica de fora', () => {
    const listed = Object.entries(forms).flatMap(([species, list]) => list.map(form => `${species}-${form}.webp`)).sort();
    for (const folder of ['public/sprites', 'public/sprites/shiny']) {
      expect(readdirSync(folder).filter(file => file.includes('-')).sort()).toEqual(listed);
    }
  });

  it('escolhe a forma, a fêmea e o brilhante, e volta à espécie quando não há desenho', () => {
    expect(iconName({ species: 38, form: '1' })).toBe('38-1');
    expect(iconName({ species: 38, form: '0' })).toBe('38');
    expect(iconName({ species: 38, form: '1', shiny: true })).toBe('shiny/38-1');
    expect(iconName({ species: 521, form: 'f' })).toBe('521-f');
    expect(iconName({ species: 773, form: '4' })).toBe('773');
    expect(iconName({ species: 25 })).toBe('25');
    expect(iconName({ species: 25, form: '1', egg: true })).toBe('egg');
    expect(iconName({ species: 1026 })).toBe('unknown');
  });

  it('no mapa, quem plana tem o desenho de asas abertas, comum e brilhante', () => {
    const files = [...GLIDERS].map(species => `${species}.webp`).sort();
    for (const folder of ['public/sprites/voo', 'public/sprites/voo/shiny']) expect(readdirSync(folder).filter(file => file.endsWith('.webp')).sort()).toEqual(files);
    expect(walkerIcon({ species: 6 })).toBe('voo/6');
    expect(walkerIcon({ species: 6, shiny: true })).toBe('voo/shiny/6');
    expect(walkerIcon({ species: 6, egg: true })).toBe('egg');
    expect(walkerIcon({ species: 25 })).toBe('25');
  });

  it('Vivillon: o desenho da espécie é o Meadow, e o Icy Snow tem o seu', () => {
    expect([iconName({ species: 666, form: '0' }), iconName({ species: 666, form: '6' })]).toEqual(['666-0', '666']);
  });
});
