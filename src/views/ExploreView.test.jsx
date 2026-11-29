import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../components/PuzzleDetailModal', () => ({
  default: ({ puzzle, users }) => (
    <div role="dialog" data-owner-avatar={users.find((user) => user.id === puzzle.userId)?.avatar}>
      {puzzle.title}
    </div>
  ),
}));

import ExploreView from './ExploreView';

describe('ExploreView', () => {
  it('passes the current public profile to the puzzle detail modal', () => {
    render(
      <ExploreView
        puzzles={[
          {
            id: 'puzzle-1',
            userId: 'user-b',
            userName: 'Beto',
            title: 'Puzzle para intercambiar',
            pieces: 500,
            city: 'Buenos Aires',
            status: 'Disponible',
          },
        ]}
        users={[{ id: 'user-b', name: 'Beto', avatar: 'current-avatar.jpg' }]}
      />
    );

    fireEvent.click(screen.getByText('Puzzle para intercambiar'));

    expect(screen.getByRole('dialog').getAttribute('data-owner-avatar')).toBe(
      'current-avatar.jpg'
    );
  });
});
