import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import InstagramStoryShareButton from './InstagramStoryShareButton';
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

describe('InstagramStoryShareButton', () => {
  it('opens the share options after preparing the photo', async () => {
    const file = new File(['image'], 'finito-puzzle.jpg', {
      type: 'image/jpeg',
    });
    prepareImageToShare.mockResolvedValue(file);
    canSharePreparedImage.mockReturnValue(true);
    sharePreparedImage.mockResolvedValue('shared');

    render(
      <InstagramStoryShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
        t={{
          instagramStoryShare: 'Compartir',
          instagramStoryOpenShare: 'Elegir Instagram',
          instagramStoryReady: 'Foto lista para compartir.',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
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

  it('offers a retry button when the browser requires a fresh share gesture', async () => {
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
      <InstagramStoryShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Historia IG' }));
    const openShareButton = await screen.findByRole('button', {
      name: 'Elegir Instagram',
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Foto lista.'
    );

    fireEvent.click(openShareButton);

    await waitFor(() => {
      expect(sharePreparedImage).toHaveBeenCalledTimes(2);
    });
  });

  it('shows a clear download fallback when file sharing is unavailable', async () => {
    prepareImageToShare.mockResolvedValue(
      new File(['image'], 'finito-puzzle.jpg', { type: 'image/jpeg' })
    );
    canSharePreparedImage.mockReturnValue(false);

    render(
      <InstagramStoryShareButton
        imageUrl="https://storage.example/puzzle.jpg"
        title="Puzzle armado"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Historia IG' }));

    expect(await screen.findByRole('button', { name: 'Descargar para Instagram' })).toBeTruthy();
    expect((await screen.findByRole('status')).textContent).toContain(
      'Este navegador no abre opciones para compartir fotos'
    );
  });
});
