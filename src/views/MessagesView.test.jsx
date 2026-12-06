import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const docMock = vi.hoisted(() => vi.fn());
const updateDocMock = vi.hoisted(() => vi.fn());
const collectionMock = vi.hoisted(() => vi.fn());
const getDocsMock = vi.hoisted(() => vi.fn());
const onSnapshotMock = vi.hoisted(() => vi.fn());
const startAfterMock = vi.hoisted(() => vi.fn((document) => ({ startAfter: document })));
const writeBatchMock = vi.hoisted(() => vi.fn());
const batchSetMock = vi.hoisted(() => vi.fn());
const batchUpdateMock = vi.hoisted(() => vi.fn());
const batchCommitMock = vi.hoisted(() => vi.fn());

vi.mock('firebase/firestore', () => ({
  collection: collectionMock,
  doc: docMock,
  getDocs: getDocsMock,
  limit: vi.fn((value) => ({ limit: value })),
  onSnapshot: onSnapshotMock,
  orderBy: vi.fn((...args) => ({ orderBy: args })),
  query: vi.fn((...args) => ({ query: args })),
  startAfter: startAfterMock,
  updateDoc: updateDocMock,
  writeBatch: writeBatchMock,
}));

vi.mock('../firebase/config', () => ({ db: {} }));

import MessagesView from './MessagesView';

const originalScrollIntoView = Element.prototype.scrollIntoView;

function renderChat(proposalId) {
  const proposal = {
    id: proposalId,
    senderId: 'user-a',
    senderName: 'Ana',
    receiverId: 'user-b',
    receiverName: 'Beto',
    status: 'accepted',
    readBy: { 'user-a': true, 'user-b': false },
    messages: [],
    confirmations: { 'user-a': false, 'user-b': false },
  };

  return render(
    <MessagesView
      proposals={[proposal]}
      setProposals={vi.fn()}
      currentUser={{ id: 'user-a', name: 'Ana' }}
      users={[{ id: 'user-b', name: 'Beto' }]}
      selectedProposalId={proposalId}
    />
  );
}

describe('MessagesView chat persistence', () => {
  beforeEach(() => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    docMock.mockReset();
    docMock.mockImplementation((...args) =>
      args.length === 1
        ? { collection: args[0], id: 'message-new' }
        : { collection: args[1], id: args[2] }
    );
    collectionMock.mockReset();
    collectionMock.mockImplementation((...args) => ({ collection: args }));
    getDocsMock.mockReset().mockResolvedValue({ docs: [] });
    onSnapshotMock.mockReset();
    onSnapshotMock.mockImplementation((_, callback) => {
      callback?.({ docs: [] });
      return vi.fn();
    });
    startAfterMock.mockClear();
    updateDocMock.mockReset();
    updateDocMock.mockResolvedValue();
    batchSetMock.mockReset();
    batchUpdateMock.mockReset();
    batchCommitMock.mockReset();
    batchCommitMock.mockResolvedValue();
    writeBatchMock.mockReset();
    writeBatchMock.mockReturnValue({
      set: batchSetMock,
      update: batchUpdateMock,
      commit: batchCommitMock,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalScrollIntoView) {
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value: originalScrollIntoView,
      });
    } else {
      delete Element.prototype.scrollIntoView;
    }
  });

  it('prevents sending until the temporary chat has a Firestore ID', () => {
    renderChat('prop-temporary');

    expect(screen.getByPlaceholderText('Conectando el chat...').disabled).toBe(true);
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('focuses the message field when opening a persisted chat', () => {
    renderChat('tAbCdEfGhIjKlMnOpQrS');

    expect(document.activeElement).toBe(
      screen.getByPlaceholderText('Escribí un mensaje...')
    );
  });

  it('loads older chat messages from the subcollection on demand', async () => {
    const latestDocs = Array.from({ length: 100 }, (_, index) => ({
      id: `message-${index}`,
      data: () => ({
        senderId: 'user-b',
        sender: 'Beto',
        text: `Mensaje ${index}`,
        sentAt: 100 - index,
      }),
    }));
    const olderDocument = {
      id: 'message-older',
      data: () => ({
        senderId: 'user-b',
        sender: 'Beto',
        text: 'Mensaje anterior',
        sentAt: 0,
      }),
    };
    onSnapshotMock.mockImplementation((_, callback) => {
      callback?.({ docs: latestDocs });
      return vi.fn();
    });
    getDocsMock.mockResolvedValue({ docs: [olderDocument] });
    renderChat('tAbCdEfGhIjKlMnOpQrS');

    fireEvent.click(
      screen.getByRole('button', { name: 'Cargar mensajes anteriores' })
    );

    expect(await screen.findByText('Mensaje anterior')).toBeTruthy();
    expect(getDocsMock).toHaveBeenCalledOnce();
    expect(startAfterMock).toHaveBeenCalledWith(latestDocs[latestDocs.length - 1]);
  });

  it('inserts a selected emoji into the chat message input', () => {
    renderChat('tAbCdEfGhIjKlMnOpQrS');

    const input = screen.getByPlaceholderText('Escribí un mensaje...');
    fireEvent.change(input, { target: { value: 'Hola' } });
    fireEvent.click(screen.getByRole('button', { name: 'Emojis' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Insertar emoji 🧩' })
    );

    expect(input.value).toBe('Hola🧩');
  });

  it('prefers the current public profile avatar over the proposal snapshot', () => {
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            receiverAvatar: 'old-avatar.jpg',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': false },
            messages: [],
            confirmations: { 'user-a': false, 'user-b': false },
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto', avatar: 'current-avatar.jpg' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    expect(screen.getByAltText('Beto').getAttribute('src')).toBe('current-avatar.jpg');
  });

  it('persists messages and restores input focus after sending', async () => {
    const sentAt = new Date('2026-11-28T16:40:00.000Z').getTime();
    vi.spyOn(Date, 'now').mockReturnValue(sentAt);
    let finishUpdate;
    batchCommitMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpdate = resolve;
        })
    );
    renderChat('tAbCdEfGhIjKlMnOpQrS');

    const input = screen.getByPlaceholderText('Escribí un mensaje...');
    const focus = vi.spyOn(input, 'focus');
    fireEvent.change(input, {
      target: { value: 'Hola, coordinemos el intercambio.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(collectionMock).toHaveBeenCalledWith(
      { collection: 'proposals', id: 'tAbCdEfGhIjKlMnOpQrS' },
      'messages'
    );
    expect(batchSetMock).toHaveBeenCalledWith(
      { collection: expect.any(Object), id: 'message-new' },
      {
        senderId: 'user-a',
        sender: 'Ana',
        text: 'Hola, coordinemos el intercambio.',
        time: 'Hace un momento',
        sentAt,
      }
    );
    expect(batchUpdateMock).toHaveBeenCalledWith(
      { collection: 'proposals', id: 'tAbCdEfGhIjKlMnOpQrS' },
      {
        readBy: { 'user-a': true, 'user-b': false },
        lastMessage: {
          senderId: 'user-a',
          sender: 'Ana',
          text: 'Hola, coordinemos el intercambio.',
          time: 'Hace un momento',
          sentAt,
        },
      }
    );
    expect(focus).toHaveBeenCalled();
    expect(input.disabled).toBe(false);
    await act(async () => {
      finishUpdate();
    });
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('stores the current user as the author of their confirmation', async () => {
    const onConfirmTrade = vi.fn();
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': false },
            messages: [],
            confirmations: { 'user-a': false, 'user-b': false },
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
        onConfirmTrade={onConfirmTrade}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar intercambio' })
    );

    await waitFor(() =>
      expect(
        batchUpdateMock.mock.calls.some(([, fields]) => fields.confirmations)
      ).toBe(true)
    );
    const [, update] = batchUpdateMock.mock.calls.find(
      ([, fields]) => fields.confirmations
    );
    const confirmationMessage = batchSetMock.mock.calls[0][1];

    expect(update.confirmations).toEqual({
      'user-a': true,
      'user-b': false,
    });
    expect(confirmationMessage).toMatchObject({
      senderId: 'user-a',
      sender: 'Ana',
    });
    expect(confirmationMessage.isSystem).toBeUndefined();
    expect(update.status).toBeUndefined();
    expect(onConfirmTrade).not.toHaveBeenCalled();
  });

  it('unhides the chat and marks it unread when the other participant sends a message', async () => {
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': true },
            hiddenBy: { 'user-a': true },
            messages: [],
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-b', name: 'Beto' }}
        users={[{ id: 'user-a', name: 'Ana' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Escribí un mensaje...'), {
      target: { value: 'Sigo interesado en el intercambio.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      const update = batchUpdateMock.mock.calls.find(
        ([, fields]) => fields.lastMessage
      )?.[1];
      expect(update?.hiddenBy).toEqual({ 'user-a': false });
      expect(update?.readBy).toEqual({ 'user-a': false, 'user-b': true });
    });
  });

  it('unhides the chat and notifies the other user when confirming the trade', async () => {
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': true },
            hiddenBy: { 'user-a': true },
            messages: [],
            confirmations: { 'user-a': false, 'user-b': false },
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-b', name: 'Beto' }}
        users={[{ id: 'user-a', name: 'Ana' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar intercambio' })
    );

    await waitFor(() => {
      const update = batchUpdateMock.mock.calls.find(
        ([, fields]) => fields.confirmations
      )?.[1];
      expect(update?.hiddenBy).toEqual({ 'user-a': false });
      expect(update?.readBy).toEqual({ 'user-a': false, 'user-b': true });
    });
  });

  it('explains that Firestore rules must be updated if reactivating a hidden chat is denied', async () => {
    const permissionError = new Error('Missing or insufficient permissions');
    permissionError.code = 'permission-denied';
    batchCommitMock.mockRejectedValue(permissionError);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': true },
            hiddenBy: { 'user-a': true },
            messages: [],
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-b', name: 'Beto' }}
        users={[{ id: 'user-a', name: 'Ana' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Escribí un mensaje...'), {
      target: { value: 'Hola' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Actualizá las reglas de Firestore'
    );
  });

  it('completes the trade only when the other participant already confirmed', async () => {
    const onConfirmTrade = vi.fn();
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': false },
            messages: [],
            confirmations: { 'user-a': false, 'user-b': true },
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
        onConfirmTrade={onConfirmTrade}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar intercambio' })
    );

    await waitFor(() => expect(onConfirmTrade).toHaveBeenCalledOnce());
    const [, update] = batchUpdateMock.mock.calls.find(
      ([, fields]) => fields.confirmations
    );
    expect(update.confirmations).toEqual({
      'user-a': true,
      'user-b': true,
    });
    expect(update.status).toBe('completed');
    expect(update.completedAt).toEqual(expect.any(Number));
  });

  it('shows both trade puzzles and a clear notice when the other person confirmed', () => {
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': true },
            confirmations: { 'user-a': false, 'user-b': true },
            requestedPuzzleId: 'requested-puzzle',
            offeredPuzzleId: 'offered-puzzle',
            puzzleTargetTitle: 'Puzzle solicitado',
            puzzleOfferedTitle: 'Puzzle ofrecido',
            messages: [],
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        puzzles={[
          {
            id: 'requested-puzzle',
            title: 'Puzzle solicitado',
            image: 'requested.jpg',
          },
          {
            id: 'offered-puzzle',
            title: 'Puzzle ofrecido',
            images: ['offered.jpg'],
          },
        ]}
        users={[{ id: 'user-b', name: 'Beto' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    expect(screen.getByAltText('Puzzle solicitado').getAttribute('src')).toBe(
      'requested.jpg'
    );
    expect(screen.getByAltText('Puzzle ofrecido').getAttribute('src')).toBe(
      'offered.jpg'
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Beto ya confirmó el intercambio. Confirmá vos para cerrarlo.'
    );
  });

  it('uses saved puzzle photos and opens their detail from the chat', () => {
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            readBy: { 'user-a': true, 'user-b': true },
            confirmations: { 'user-a': false, 'user-b': false },
            requestedPuzzleId: 'requested-puzzle',
            offeredPuzzleId: 'offered-puzzle',
            puzzleTargetTitle: 'Puzzle guardado',
            puzzleOfferedTitle: 'Puzzle ofrecido guardado',
            requestedPuzzleSnapshot: {
              id: 'requested-puzzle',
              userId: 'user-b',
              userName: 'Beto',
              title: 'Puzzle guardado',
              pieces: 500,
              images: ['requested-snapshot.jpg', 'requested-back.jpg'],
              status: 'Disponible',
              description: 'El puzzle solicitado',
              city: 'Montevideo',
            },
            offeredPuzzleSnapshot: {
              id: 'offered-puzzle',
              userId: 'user-a',
              userName: 'Ana',
              title: 'Puzzle ofrecido guardado',
              pieces: 1000,
              images: ['offered-snapshot.jpg'],
              status: 'Disponible',
              description: '',
              city: '',
            },
            messages: [],
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    expect(screen.getByAltText('Puzzle guardado').getAttribute('src')).toBe(
      'requested-snapshot.jpg'
    );
    expect(screen.getByAltText('Puzzle ofrecido guardado').getAttribute('src')).toBe(
      'offered-snapshot.jpg'
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Pedís: Puzzle guardado/ })
    );

    const detailModal = screen.getByRole('dialog', { name: 'Puzzle guardado' });
    expect(detailModal).toBeTruthy();
    expect(screen.getByAltText('Puzzle guardado - 2').getAttribute('src')).toBe(
      'requested-back.jpg'
    );
  });

  it('keeps the message and reports the error when Firestore rejects it', async () => {
    batchCommitMock.mockRejectedValue(new Error('permission-denied'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderChat('tAbCdEfGhIjKlMnOpQrS');

    const input = screen.getByPlaceholderText('Escribí un mensaje...');
    fireEvent.change(input, { target: { value: 'Hola' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'No se pudo enviar el mensaje.'
    );
    expect(input.value).toBe('Hola');
  });

  it('labels conversations with unread messages in the inbox', () => {
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-b',
            senderName: 'Beto',
            receiverId: 'user-a',
            receiverName: 'Ana',
            status: 'accepted',
            read: true,
            readBy: { 'user-a': false, 'user-b': true },
            messages: [{ senderId: 'user-b', text: 'Hola' }],
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto' }]}
      />
    );

    expect(screen.getByText('Sin leer')).toBeTruthy();
  });

  it('renders persisted message timestamps as a local hour', () => {
    const sentAt = new Date('2026-11-28T16:40:00.000Z').getTime();
    const expectedTime = new Intl.DateTimeFormat('es', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(sentAt));

    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-b',
            senderName: 'Beto',
            receiverId: 'user-a',
            receiverName: 'Ana',
            status: 'accepted',
            messages: [
              {
                senderId: 'user-b',
                text: 'Hola',
                time: 'Hace un momento',
                sentAt,
              },
            ],
          },
        ]}
        setProposals={vi.fn()}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
        lang="es"
      />
    );

    expect(screen.getByText(expectedTime)).toBeTruthy();
    expect(screen.queryByText('Hace un momento')).toBeNull();
  });

  it('asks before hiding a chat from only the current user inbox', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const setProposals = vi.fn();
    render(
      <MessagesView
        proposals={[
          {
            id: 'tAbCdEfGhIjKlMnOpQrS',
            senderId: 'user-a',
            senderName: 'Ana',
            receiverId: 'user-b',
            receiverName: 'Beto',
            status: 'accepted',
            messages: [],
          },
        ]}
        setProposals={setProposals}
        currentUser={{ id: 'user-a', name: 'Ana' }}
        users={[{ id: 'user-b', name: 'Beto' }]}
        selectedProposalId="tAbCdEfGhIjKlMnOpQrS"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar chat' }));

    expect(confirm).toHaveBeenCalledWith(
      '¿Eliminar este chat de tu buzón? La otra persona conservará la conversación.'
    );
    await waitFor(() =>
      expect(updateDocMock).toHaveBeenCalledWith(
        { collection: 'proposals', id: 'tAbCdEfGhIjKlMnOpQrS' },
        { 'hiddenBy.user-a': true }
      )
    );
    expect(screen.queryByPlaceholderText('Escribí un mensaje...')).toBeNull();
  });

  it('keeps the chat open if deletion is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderChat('tAbCdEfGhIjKlMnOpQrS');

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar chat' }));

    expect(screen.getByPlaceholderText('Escribí un mensaje...')).toBeTruthy();
    expect(
      updateDocMock.mock.calls.some(([, fields]) =>
        Object.keys(fields).some((field) => field.startsWith('hiddenBy.'))
      )
    ).toBe(false);
  });
});
