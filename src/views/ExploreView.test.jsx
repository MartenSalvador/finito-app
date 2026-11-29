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

  it('hides puzzles whose owner profile does not exist', () => {
    render(
      <ExploreView
        puzzles={[
          {
            id: 'orphan-puzzle',
            userId: 'missing-user',
            userName: 'Usuario inexistente',
            title: 'Puzzle de prueba',
            pieces: 500,
            status: 'Completo (500/500)',
          },
        ]}
      />
    );

    expect(screen.queryByText('Puzzle de prueba')).toBeNull();
  });

  it('translates persisted puzzle conditions into the selected language', () => {
    render(
      <ExploreView
        puzzles={[
          {
            id: 'puzzle-1',
            userId: 'user-b',
            userName: 'Beto',
            title: 'Puzzle completo',
            pieces: 500,
            status: 'Completo (500/500)',
          },
        ]}
        users={[{ id: 'user-b', name: 'Beto' }]}
        t={{ statusComplete: 'Complete (no missing pieces)' }}
      />
    );

    expect(screen.getByText('Complete (no missing pieces)')).toBeTruthy();
  });
});
