import { describe, expect, it } from 'vitest';
import { decodeSavedState, defaults } from './storage';

describe('persistência', () => {
  it('retorna padrões para entrada inválida', () => {
    expect(decodeSavedState(null)).toEqual(defaults);
    expect(decodeSavedState('{')).toEqual(defaults);
    expect(decodeSavedState('{"schemaVersion":99}')).toEqual(defaults);
  });

  it('valida seleção e preferências salvas ignorando campos legados', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      selection: { groupId: 'rel-crystal', versions: { 'rel-crystal': 'nope', 'rel-red-green-blue': 'green' } },
      preferences: { reducedMotion: true, skipIntro: 'sim', sort: 'region' },
    });
    const state = decodeSavedState(raw);
    expect(state.selection.groupId).toBe('rel-crystal');
    expect(state.selection.versions).toEqual({ 'rel-red-green-blue': 'green' });
    expect(state.preferences).toEqual({ reducedMotion: true, skipIntro: false });
  });
});