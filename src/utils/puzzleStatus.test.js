import { describe, expect, it } from 'vitest';
import { getTranslatedPuzzleStatus } from './puzzleStatus';

describe('getTranslatedPuzzleStatus', () => {
  it('translates legacy complete, missing, and sealed values', () => {
    const translations = {
      statusComplete: 'Complete',
      statusMissing: 'One piece is missing',
      statusSealed: 'New / Sealed',
    };

    expect(
      getTranslatedPuzzleStatus('Completo (1000/1000)', translations)
    ).toBe('Complete');
    expect(
      getTranslatedPuzzleStatus('Falta 1 pieza (avisado)', translations)
    ).toBe('One piece is missing');
    expect(
      getTranslatedPuzzleStatus('Nuevo / Sellado', translations)
    ).toBe('New / Sealed');
  });

  it('keeps custom or untranslated values unchanged', () => {
    expect(getTranslatedPuzzleStatus('Disponible', {})).toBe('Disponible');
    expect(getTranslatedPuzzleStatus(null, {})).toBe(null);
  });
});
