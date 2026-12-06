import { StrictMode, useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const appendProposalMessageMock = vi.hoisted(() => vi.fn());
const docMock = vi.hoisted(() => vi.fn((_, collection, id) => ({ collection, id })));
const updateDocMock = vi.hoisted(() => vi.fn());

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  arrayRemove: vi.fn(),
  arrayUnion: vi.fn((...values) => values),
  collection: vi.fn(),
  doc: docMock,
  serverTimestamp: vi.fn(),
  updateDoc: updateDocMock,
}));

vi.mock('../firebase/config', () => ({ db: {} }));
vi.mock('../utils/chatMessages', () => ({
  appendProposalMessage: appendProposalMessageMock,
}));

import { useModeration } from './useModeration';

function StrictModeWrapper({ children }) {
  return <StrictMode>{children}</StrictMode>;
}

describe('useModeration blockUser', () => {
  beforeEach(() => {
    appendProposalMessageMock.mockReset().mockResolvedValue();
    docMock.mockClear();
    updateDocMock.mockReset().mockResolvedValue();
    window.localStorage.clear();
  });

  it('persists one block message when state updaters are replayed in StrictMode', async () => {
    const initialTrades = [
      {
        id: 'firestoreTrade123',
        senderId: 'user-a',
        receiverId: 'user-b',
        status: 'pending',
      },
      {
        receiverId: 'user-b',
        status: 'pending',
      },
      {
        receiverId: 'user-c',
        status: 'pending',
      },
    ];
    const initialProposals = [
      {
        id: 'firestoreProposal123',
        senderId: 'user-a',
        receiverId: 'user-b',
        messages: [],
      },
    ];

    const { result } = renderHook(
      () => {
        const [trades, setTrades] = useState(initialTrades);
        const [proposals, setProposals] = useState(initialProposals);

        return {
          ...useModeration({
            currentUser: { id: 'user-a', name: 'Ana' },
            trades,
            setTrades,
            proposals,
            setProposals,
          }),
          trades,
          proposals,
        };
      },
      { wrapper: StrictModeWrapper }
    );

    await act(async () => {
      await result.current.blockUser('user-b', { receiverName: 'Beto' });
    });

    expect(appendProposalMessageMock).toHaveBeenCalledTimes(1);
    expect(updateDocMock).toHaveBeenCalledTimes(2);
    expect(result.current.trades[0]).toMatchObject({
      status: 'rejected',
      blockedByUser: true,
    });
    expect(result.current.trades[1]).toMatchObject({
      status: 'rejected',
      blockedByUser: true,
    });
    expect(result.current.trades[2]).toMatchObject({ status: 'pending' });
    expect(result.current.proposals[0]).toMatchObject({
      blocked: true,
      blockedBy: 'user-a',
    });
  });
});
