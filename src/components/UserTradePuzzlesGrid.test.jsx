import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UserTradePuzzlesGrid from './UserTradePuzzlesGrid';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('UserTradePuzzlesGrid', () => {
  it('confirms before deleting an owned exchange puzzle', () => {
    const onDeletePuzzle = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(
      <UserTradePuzzlesGrid
        puzzles={[{ id: 'puzzle-1', title: 'Puzzle propio' }]}
        isOwnProfile
        onDeletePuzzle={onDeletePuzzle}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Eliminar publicación: Puzzle propio' })
    );

    expect(window.confirm).toHaveBeenCalledWith(
      '¿Estás seguro de eliminar esta publicación?'
    );
    expect(onDeletePuzzle).toHaveBeenCalledWith('puzzle-1');
  });

  it('keeps the puzzle when deletion is cancelled', () => {
    const onDeletePuzzle = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(
      <UserTradePuzzlesGrid
        puzzles={[{ id: 'puzzle-1', title: 'Puzzle propio' }]}
        isOwnProfile
        onDeletePuzzle={onDeletePuzzle}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Eliminar publicación: Puzzle propio' })
    );

    expect(onDeletePuzzle).not.toHaveBeenCalled();
  });

  it('translates an existing Spanish puzzle condition', () => {
    render(
      <UserTradePuzzlesGrid
        puzzles={[
          {
            id: 'puzzle-1',
            title: 'Puzzle completo',
            status: 'Completo (1000/1000)',
          },
        ]}
        t={{ statusComplete: 'Complete (no missing pieces)' }}
      />
    );

    expect(screen.getByText('Complete (no missing pieces)')).toBeTruthy();
  });
});
