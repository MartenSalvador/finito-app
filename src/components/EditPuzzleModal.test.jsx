import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const uploadImageFileMock = vi.hoisted(() => vi.fn());

vi.mock('../utils/storageHelpers', () => ({
  uploadImageFile: uploadImageFileMock,
}));

import EditPuzzleModal from './EditPuzzleModal';

const createObjectURLDescriptor = Object.getOwnPropertyDescriptor(
  URL,
  'createObjectURL'
);
const revokeObjectURLDescriptor = Object.getOwnPropertyDescriptor(
  URL,
  'revokeObjectURL'
);

afterEach(() => {
  vi.restoreAllMocks();
  if (createObjectURLDescriptor) {
    Object.defineProperty(URL, 'createObjectURL', createObjectURLDescriptor);
  } else {
    delete URL.createObjectURL;
  }
  if (revokeObjectURLDescriptor) {
    Object.defineProperty(URL, 'revokeObjectURL', revokeObjectURLDescriptor);
  } else {
    delete URL.revokeObjectURL;
  }
});

describe('EditPuzzleModal photo uploads', () => {
  it('replaces listing photos by uploading files instead of entering URLs', async () => {
    uploadImageFileMock.mockReset().mockResolvedValue(
      'https://storage.example/new-photo.jpg'
    );
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:edit-photo'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const onSave = vi.fn().mockResolvedValue(undefined);
    const photo = new File(['image'], 'new-photo.jpg', { type: 'image/jpeg' });
    const { container } = render(
      <EditPuzzleModal
        puzzle={{
          id: 'puzzle-1',
          userId: 'user-a',
          title: 'Puzzle de prueba',
          pieces: 500,
          status: 'Nuevo / Sellado',
          city: 'Bremen',
          lat: 53.05,
          lon: 8.63,
          images: ['https://storage.example/old-photo.jpg'],
        }}
        onSave={onSave}
        onClose={vi.fn()}
        t={{
          replacePuzzlePhoto: 'Replace current photo',
          saveChanges: 'Save changes',
          additionalPhotoPlaceholder: (index) => `Choose photo ${index}`,
        }}
      />
    );

    expect(container.querySelector('input[type="url"]')).toBeNull();
    expect(screen.getByAltText('Puzzle de prueba 1').getAttribute('src')).toBe(
      'https://storage.example/old-photo.jpg'
    );
    fireEvent.change(
      screen.getByLabelText('Replace current photo'),
      { target: { files: [photo] } }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(uploadImageFileMock).toHaveBeenCalledWith(photo, 'puzzles');
    expect(onSave.mock.calls[0][0].images).toEqual([
      'https://storage.example/new-photo.jpg',
    ]);
  });
});
