import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PuzzleDetailModal from './PuzzleDetailModal';

describe('PuzzleDetailModal profile context', () => {
  it('shows the owner avatar and hides favorite for the current user puzzle', () => {
    render(
      <PuzzleDetailModal
        puzzle={{
          id: 'puzzle-1',
          userId: 'user-a',
          userName: 'Ana',
          title: 'Puzzle propio',
          pieces: 500,
        }}
        currentUser={{ id: 'user-a', name: 'Ana', avatar: 'ana-profile.jpg' }}
        favorites={[]}
        toggleFavorite={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByAltText('Ana').getAttribute('src')).toBe('ana-profile.jpg');
    expect(screen.queryByTitle('Favorito')).toBeNull();
  });

  it('translates the stored Spanish puzzle condition', () => {
    render(
      <PuzzleDetailModal
        puzzle={{
          id: 'puzzle-1',
          userId: 'user-b',
          title: 'Puzzle completo',
          status: 'Completo (100% garantizado)',
        }}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto' }]}
        t={{ statusComplete: 'Complete (no missing pieces)' }}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Complete (no missing pieces)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Compartir' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(
      screen.getByRole('button', { name: 'Historia de Instagram' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Compartir enlace' })).toBeTruthy();
  });
});
