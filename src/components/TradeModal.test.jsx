import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TradeModal from './TradeModal';

describe('TradeModal puzzle availability', () => {
  it('releases a puzzle after its trade is rejected', () => {
    render(
      <TradeModal
        puzzle={{ id: 'target-puzzle', userId: 'user-b', title: 'Puzzle objetivo' }}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        puzzles={[
          {
            id: 'own-puzzle',
            userId: 'user-a',
            title: 'Mi puzzle',
            pieces: 500,
          },
        ]}
        trades={[
          {
            id: 'rejected-trade',
            status: 'pending',
            rejectedAt: Date.now(),
            requestedPuzzleId: 'target-puzzle',
            offeredPuzzleId: 'own-puzzle',
          },
        ]}
      />
    );

    expect(screen.getByRole('option', { name: 'Mi puzzle (500 piezas)' })).toBeTruthy();
  });

  it('releases a puzzle after its proposal is cancelled by the sender', () => {
    render(
      <TradeModal
        puzzle={{ id: 'target-puzzle', userId: 'user-b', title: 'Puzzle objetivo' }}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        puzzles={[
          {
            id: 'own-puzzle',
            userId: 'user-a',
            title: 'Mi puzzle',
            pieces: 500,
          },
        ]}
        trades={[
          {
            id: 'cancelled-trade',
            status: 'cancelled',
            cancelledAt: Date.now(),
            requestedPuzzleId: 'target-puzzle',
            offeredPuzzleId: 'own-puzzle',
          },
        ]}
      />
    );

    expect(screen.getByRole('option', { name: 'Mi puzzle (500 piezas)' })).toBeTruthy();
  });
});
