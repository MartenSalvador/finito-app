import { render, screen } from '@testing-library/react';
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
});
