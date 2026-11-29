import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PuzzleShareButton from './PuzzleShareButton';
import {
  canSharePreparedImage,
  prepareImageToShare,
  sharePreparedImage,
} from '../utils/shareImageToInstagramStory';

vi.mock('../utils/shareImageToInstagramStory', () => ({
  canSharePreparedImage: vi.fn(),
  downloadPreparedImage: vi.fn(),
  prepareImageToShare: vi.fn(),
  sharePreparedImage: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe('PuzzleShareButton', () => {
  it('shows one share button with image and link options', () => {
    render(
      <PuzzleShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
      />
    );

    expect(screen.getAllByRole('button', { name: 'Compartir' })).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: 'Historia de Instagram' })
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(
      screen.getByRole('button', { name: 'Historia de Instagram' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Compartir enlace' })).toBeTruthy();
  });

  it('prepares and shares the photo from the Instagram Story option', async () => {
    const file = new File(['image'], 'finito-puzzle.jpg', {
      type: 'image/jpeg',
    });
    prepareImageToShare.mockResolvedValue(file);
    canSharePreparedImage.mockReturnValue(true);
    sharePreparedImage.mockResolvedValue('shared');

    render(
      <PuzzleShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
        t={{
          share: 'Compartir',
          instagramStoryShare: 'Historia de Instagram',
          instagramStoryOpenShare: 'Elegir Instagram',
          instagramStoryReady: 'Foto lista para compartir.',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Historia de Instagram' })
    );

    await waitFor(() => {
      expect(sharePreparedImage).toHaveBeenCalledWith(file, {
        title: 'Puzzle armado',
        text: undefined,
      });
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Se abrió el menú para compartir.'
    );
  });

  it('offers a retry from the same menu option if a fresh share gesture is required', async () => {
    const file = new File(['image'], 'finito-puzzle.jpg', {
      type: 'image/jpeg',
    });
    prepareImageToShare.mockResolvedValue(file);
    canSharePreparedImage.mockReturnValue(true);
    sharePreparedImage
      .mockRejectedValueOnce(Object.assign(new Error('Gesture required'), {
        name: 'NotAllowedError',
      }))
      .mockResolvedValue('shared');

    render(
      <PuzzleShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Historia de Instagram' })
    );
    const openShareButton = await screen.findByRole('button', {
      name: 'Abrir opciones de compartir',
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Foto lista.'
    );

    fireEvent.click(openShareButton);

    await waitFor(() => {
      expect(sharePreparedImage).toHaveBeenCalledTimes(2);
    });
  });

  it('downloads the photo when file sharing is unavailable', async () => {
    prepareImageToShare.mockResolvedValue(
      new File(['image'], 'finito-puzzle.jpg', { type: 'image/jpeg' })
    );
    canSharePreparedImage.mockReturnValue(false);

    render(
      <PuzzleShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Historia de Instagram' })
    );

    expect(
      await screen.findByRole('button', { name: 'Descargar para Instagram' })
    ).toBeTruthy();
    expect((await screen.findByRole('status')).textContent).toContain(
      'Este navegador no abre opciones para compartir fotos'
    );
  });
});
