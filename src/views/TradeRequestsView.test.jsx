import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TradeRequestsView from './TradeRequestsView';

describe('TradeRequestsView outgoing proposals', () => {
  const pendingTrade = {
    id: 'trade-doc-id',
    senderId: 'user-a',
    senderName: 'Ana',
    receiverId: 'user-b',
    receiverName: 'Beto',
    requestedPuzzleId: 'requested-puzzle',
    offeredPuzzleId: 'offered-puzzle',
    status: 'pending',
    createdAt: Date.now(),
    expiresAt: Date.now() + 60_000,
  };
  const puzzles = [
    { id: 'requested-puzzle', userId: 'user-b', title: 'Puzzle de Beto', pieces: 500 },
    { id: 'offered-puzzle', userId: 'user-a', title: 'Puzzle de Ana', pieces: 1000 },
  ];

  it('lets the sender cancel a pending proposal from the sent list', () => {
    const onCancelTrade = vi.fn();

    render(
      <TradeRequestsView
        trades={[pendingTrade]}
        puzzles={puzzles}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        onCancelTrade={onCancelTrade}
        t={{
          outgoingProposalsTab: 'Sent',
          cancelProposal: 'Cancel proposal',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Sent/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel proposal' }));

    expect(onCancelTrade).toHaveBeenCalledWith('trade-doc-id');
  });

  it('shows cancelled proposals in the sent history without a cancel action', () => {
    render(
      <TradeRequestsView
        trades={[{ ...pendingTrade, status: 'cancelled' }]}
        puzzles={puzzles}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        onCancelTrade={vi.fn()}
        t={{
          outgoingProposalsTab: 'Sent',
          cancelledProposal: 'Cancelled',
          cancelledProposalNotice: 'The puzzle is available again.',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Sent/ }));

    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('The puzzle is available again.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel proposal' })).toBeNull();
  });
});
