import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const addDocMock = vi.hoisted(() => vi.fn());
const collectionMock = vi.hoisted(() => vi.fn());
const serverTimestampMock = vi.hoisted(() => vi.fn());
const uploadImageFileMock = vi.hoisted(() => vi.fn());

vi.mock('firebase/firestore', () => ({
  addDoc: addDocMock,
  collection: collectionMock,
  serverTimestamp: serverTimestampMock,
}));
vi.mock('../firebase/config', () => ({ db: {} }));
vi.mock('../utils/storageHelpers', () => ({
  uploadImageFile: uploadImageFileMock,
}));

import PublishView from './PublishView';

const translations = new Proxy(
  {},
  {
    get: (_, key) => (key === 'additionalPhotoPlaceholder' ? (index) => `Foto ${index}` : String(key)),
  }
);

describe('PublishView image uploads', () => {
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    addDocMock.mockReset().mockResolvedValue({ id: 'puzzle-1' });
    collectionMock.mockReset().mockReturnValue({});
    serverTimestampMock.mockReset().mockReturnValue('server-timestamp');
    uploadImageFileMock
      .mockReset()
      .mockResolvedValueOnce('https://storage.example/first.jpg')
      .mockResolvedValueOnce('https://storage.example/second.jpg');

    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        value: originalCreateObjectURL,
      });
    } else {
      delete URL.createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        value: originalRevokeObjectURL,
      });
    } else {
      delete URL.revokeObjectURL;
    }
  });

  it('uploads each selected photo through the size-limited puzzle helper', async () => {
    const addPuzzle = vi.fn();
    const { container } = render(
      <PublishView
        currentUser={{ id: 'user-a', name: 'Ana' }}
        addPuzzle={addPuzzle}
        t={translations}
      />
    );

    expect(container.querySelector('input[type="url"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'URL' })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('titlePlaceholder'), {
      target: { value: 'Paisaje' },
    });
    let fileInputs = container.querySelectorAll('input[type="file"]');
    const firstPhoto = new File(['first'], 'first.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInputs[0], { target: { files: [firstPhoto] } });

    fireEvent.click(screen.getByRole('button', { name: 'addAnotherPhoto' }));
    fileInputs = container.querySelectorAll('input[type="file"]');
    const secondPhoto = new File(['second'], 'second.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInputs[1], { target: { files: [secondPhoto] } });
    fireEvent.click(screen.getByRole('button', { name: 'publishBtn' }));

    await waitFor(() => expect(addPuzzle).toHaveBeenCalledOnce());

    expect(uploadImageFileMock).toHaveBeenNthCalledWith(1, firstPhoto, 'puzzles');
    expect(uploadImageFileMock).toHaveBeenNthCalledWith(2, secondPhoto, 'puzzles');
    expect(addDocMock.mock.calls[0][1].images).toEqual([
      'https://storage.example/first.jpg',
      'https://storage.example/second.jpg',
    ]);
    expect(addDocMock.mock.calls[0][1]).not.toHaveProperty('cp');
    expect(addDocMock.mock.calls[0][1]).not.toHaveProperty('lat');
    expect(addDocMock.mock.calls[0][1]).not.toHaveProperty('lon');
    expect(addDocMock.mock.calls[0][1].latBucket).toBe(5305);
    expect(addDocMock.mock.calls[0][1].lonBucket).toBe(863);
    expect(addPuzzle.mock.calls[0][0].lat).toBe(53.05);
    expect(addPuzzle.mock.calls[0][0].lon).toBe(8.63);
  });
});
