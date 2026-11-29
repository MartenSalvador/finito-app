import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CompletedGallerySection from './CompletedGallerySection';
import UserTradePuzzlesGrid from '../UserTradePuzzlesGrid';

describe('CompletedGallerySection', () => {
  it('uses the same grid and image framing as the trade puzzle gallery', () => {
    const { container } = render(
      <>
        <UserTradePuzzlesGrid
          puzzles={[
            {
              id: 'trade-1',
              userId: 'user-a',
              title: 'Puzzle para intercambio',
              image: 'trade.jpg',
              pieces: 500,
            },
          ]}
          isOwnProfile
        />
        <CompletedGallerySection
          userId="user-a"
          completedPuzzles={[
            {
              id: 'completed-1',
              userId: 'user-a',
              title: 'Puzzle terminado',
              image: 'completed.jpg',
            },
          ]}
        />
      </>
    );

    const [tradeGrid, completedGrid] = container.querySelectorAll('.grid');
    const tradeImageFrame = screen.getByAltText('Puzzle para intercambio').parentElement;
    const completedImageFrame = screen.getByAltText('Puzzle terminado').parentElement;

    expect(completedGrid.className).toBe(tradeGrid.className);
    expect(completedImageFrame.className).toBe(tradeImageFrame.className);
  });

  it('renders completed puzzles in the gallery without an accordion control', () => {
    render(
      <CompletedGallerySection
        userId="user-a"
        completedPuzzles={[
          {
            id: 'completed-1',
            userId: 'user-a',
            title: 'Puzzle terminado',
            image: 'puzzle.jpg',
          },
        ]}
      />
    );

    expect(screen.getByText('Puzzle terminado')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Puzzle terminado' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Puzzles armados/i })).toBeNull();
  });

  it('keeps entered data and shows an error when saving fails', async () => {
    const onAddCompletedPuzzle = vi
      .fn()
      .mockRejectedValue(new Error('La imagen supera el límite de 5 MB.'));

    render(
      <CompletedGallerySection
        userId="user-a"
        onAddCompletedPuzzle={onAddCompletedPuzzle}
        defaultOpen
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Subir puzzle terminado' }));
    fireEvent.change(
      screen.getByPlaceholderText('Ej: Noche Estrellada 1000 piezas'),
      { target: { value: 'Noche Estrellada' } }
    );
    fireEvent.change(screen.getByPlaceholderText('URL de la foto https://...'), {
      target: { value: 'https://example.com/puzzle.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar en mi galería' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'La imagen supera el límite de 5 MB.'
    );
    expect(
      screen.getByPlaceholderText('Ej: Noche Estrellada 1000 piezas').value
    ).toBe('Noche Estrellada');
    expect(screen.getByPlaceholderText('URL de la foto https://...').value).toBe(
      'https://example.com/puzzle.jpg'
    );
  });
});
