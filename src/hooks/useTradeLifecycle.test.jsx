import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const arrayRemoveMock = vi.hoisted(() => vi.fn((id) => ({ remove: id })));
const authMock = vi.hoisted(() => ({ currentUser: { uid: 'user-a' } }));
const deleteDocMock = vi.hoisted(() => vi.fn());
const docMock = vi.hoisted(() => vi.fn());
const getDocMock = vi.hoisted(() => vi.fn());
const updateDocMock = vi.hoisted(() => vi.fn());

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  arrayRemove: arrayRemoveMock,
  collection: vi.fn(),
  deleteDoc: deleteDocMock,
  doc: docMock,
  getDoc: getDocMock,
  serverTimestamp: vi.fn(),
  updateDoc: updateDocMock,
}));

vi.mock('../firebase/config', () => ({ auth: authMock, db: {} }));

import { useTradeLifecycle } from './useTradeLifecycle';

const puzzleFixtures = [
  { id: 'requested-puzzle', userId: 'user-b', title: 'Puzzle solicitado' },
  { id: 'offered-puzzle', userId: 'user-a', title: 'Puzzle ofrecido' },
];

function createHookProps(overrides = {}) {
  const props = {
    currentUser: { id: 'user-a', name: 'Ana' },
    users: [],
    puzzles: puzzleFixtures,
    setPuzzles: vi.fn(),
    setFavorites: vi.fn(),
    setActiveTab: vi.fn(),
    trades: [],
    setTrades: vi.fn(),
    proposals: [],
    setProposals: vi.fn(),
    ...overrides,
  };
  authMock.currentUser = { uid: props.currentUser?.id || null };
  return props;
}

describe('useTradeLifecycle completed exchanges', () => {
  beforeEach(() => {
    deleteDocMock.mockReset().mockResolvedValue();
    docMock.mockReset().mockImplementation((_, collection, id) => ({
      collection,
      id,
    }));
    getDocMock.mockReset().mockImplementation(async (reference) => {
      const puzzle = puzzleFixtures.find((item) => item.id === reference.id);
      return {
        exists: () => Boolean(puzzle),
        data: () => puzzle,
      };
    });
    updateDocMock.mockReset().mockResolvedValue();
  });

  afterEach(() => vi.restoreAllMocks());

  it('keeps the owner’s puzzle until the owner-scoped cleanup effect runs', async () => {
    const props = createHookProps({
      currentUser: { id: 'user-b', name: 'Beto' },
      trades: [
        {
          id: 'tradeDocId1234567890',
          chatProposalId: 'proposalDocId123456789',
          status: 'accepted',
        },
      ],
    });
    const { result, unmount } = renderHook(() => useTradeLifecycle(props));

    await act(async () => {
      await result.current.completeTrade({
        id: 'proposalDocId123456789',
        tradeId: 'tradeDocId1234567890',
        senderId: 'user-a',
        receiverId: 'user-b',
        requestedPuzzleId: 'requested-puzzle',
        offeredPuzzleId: 'offered-puzzle',
        confirmations: { 'user-a': true, 'user-b': true },
        status: 'completed',
      });
    });

    expect(deleteDocMock).not.toHaveBeenCalled();
    const updatePuzzles = props.setPuzzles.mock.calls[0][0];
    expect(updatePuzzles(puzzleFixtures).map((puzzle) => puzzle.id)).toEqual([
      'requested-puzzle',
    ]);
    unmount();
  });

  it('does not delete another participant’s puzzle during completed-trade cleanup', () => {
    const props = createHookProps({
      currentUser: { id: 'user-b', name: 'Beto' },
      puzzles: puzzleFixtures.map((puzzle) => ({
        ...puzzle,
        userId: 'user-a',
      })),
      proposals: [
        {
          id: 'proposalDocId123456789',
          senderId: 'user-a',
          receiverId: 'user-b',
          requestedPuzzleId: 'requested-puzzle',
          offeredPuzzleId: 'offered-puzzle',
          confirmations: { 'user-a': true, 'user-b': true },
          status: 'completed',
        },
      ],
    });
    const { unmount } = renderHook(() => useTradeLifecycle(props));

    expect(deleteDocMock).not.toHaveBeenCalled();
    expect(getDocMock).not.toHaveBeenCalled();
    unmount();
  });

  it('removes this user’s puzzle when a completed exchange arrives from Firestore', async () => {
    const props = createHookProps({
      proposals: [
        {
          id: 'proposalDocId123456789',
          tradeId: 'tradeDocId1234567890',
          senderId: 'user-a',
          receiverId: 'user-b',
          requestedPuzzleId: 'requested-puzzle',
          offeredPuzzleId: 'offered-puzzle',
          confirmations: { 'user-a': true, 'user-b': true },
          status: 'completed',
        },
      ],
    });
    const { unmount } = renderHook(() => useTradeLifecycle(props));

    await waitFor(() => {
      expect(deleteDocMock).toHaveBeenCalledTimes(1);
      expect(docMock).toHaveBeenCalledWith({}, 'puzzles', 'offered-puzzle');
    });
    unmount();
  });

  it('cancels the current user’s pending proposal and persists the release state', async () => {
    const pendingTrade = {
      id: 'tradeDocId1234567890',
      senderId: 'user-a',
      receiverId: 'user-b',
      status: 'pending',
      offeredPuzzleId: 'offered-puzzle',
    };
    const props = createHookProps({ trades: [pendingTrade] });
    const { result, unmount } = renderHook(() => useTradeLifecycle(props));

    await act(async () => {
      await result.current.cancelTrade(pendingTrade.id);
    });

    expect(updateDocMock).toHaveBeenCalledWith(
      { collection: 'trades', id: pendingTrade.id },
      expect.objectContaining({
        status: 'cancelled',
        cancelledAt: expect.any(Number),
      })
    );
    const setTradesCalls = props.setTrades.mock.calls;
    const updateTrades = setTradesCalls[setTradesCalls.length - 1][0];
    expect(updateTrades([pendingTrade])[0].status).toBe('cancelled');
    unmount();
  });

  it('does not cancel another user’s or an accepted proposal', async () => {
    const pendingTrade = {
      id: 'tradeDocId1234567890',
      senderId: 'user-a',
      receiverId: 'user-b',
      status: 'pending',
    };
    const props = createHookProps({
      currentUser: { id: 'user-b', name: 'Beto' },
      trades: [pendingTrade],
    });
    const { result, rerender, unmount } = renderHook(
      ({ hookProps }) => useTradeLifecycle(hookProps),
      { initialProps: { hookProps: props } }
    );

    await act(async () => {
      await result.current.cancelTrade(pendingTrade.id);
    });
    expect(updateDocMock).not.toHaveBeenCalled();

    const acceptedProps = createHookProps({
      trades: [{ ...pendingTrade, status: 'accepted' }],
    });
    rerender({ hookProps: acceptedProps });
    await act(async () => {
      await result.current.cancelTrade(pendingTrade.id);
    });
    expect(updateDocMock).not.toHaveBeenCalled();
    unmount();
  });
});
