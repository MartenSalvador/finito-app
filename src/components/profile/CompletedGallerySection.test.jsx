import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CompletedGallerySection from './CompletedGallerySection';
import UserTradePuzzlesGrid from '../UserTradePuzzlesGrid';

const createObjectURLDescriptor = Object.getOwnPropertyDescriptor(
  URL,
  'createObjectURL'
);
const revokeObjectURLDescriptor = Object.getOwnPropertyDescriptor(
  URL,
  'revokeObjectURL'
);

afterEach(() => {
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
    expect(screen.getByRole('button', { name: 'Compartir' })).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Historia de Instagram' })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(
      screen.getByRole('button', { name: 'Historia de Instagram' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Compartir enlace' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Puzzles armados/i })).toBeNull();
  });

  it('loads older completed puzzles when another page is available', async () => {
    const onLoadMore = vi.fn().mockResolvedValue();
    render(
      <CompletedGallerySection
        userId="user-a"
        hasMore
        onLoadMore={onLoadMore}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cargar más' }));

    await waitFor(() => expect(onLoadMore).toHaveBeenCalledOnce());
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
    const file = new File(['image'], 'puzzle.jpg', { type: 'image/jpeg' });
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:completed-preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    fireEvent.change(screen.getByLabelText('Subir imagen'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar en mi galería' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'La imagen supera el límite de 5 MB.'
    );
    expect(onAddCompletedPuzzle).toHaveBeenCalledWith(
      expect.objectContaining({ image: '', imageFile: file })
    );
    expect(
      screen.getByPlaceholderText('Ej: Noche Estrellada 1000 piezas').value
    ).toBe('Noche Estrellada');
    expect(screen.queryByPlaceholderText(/URL de la foto/)).toBeNull();
  });
});
