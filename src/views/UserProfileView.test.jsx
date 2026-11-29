import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/UserBadgesSection', () => ({ default: () => null }));
vi.mock('../components/UserTradePuzzlesGrid', () => ({
  default: ({ puzzles, onSelectPuzzle }) => (
    <button type="button" onClick={() => onSelectPuzzle(puzzles[0])}>
      Abrir puzzle
    </button>
  ),
}));
vi.mock('../components/profile/CompletedGallerySection', () => ({
  default: () => null,
}));
vi.mock('../components/profile/CompletedPuzzleModal', () => ({
  default: () => null,
}));
vi.mock('../components/PuzzleDetailModal', () => ({
  default: ({ puzzle }) => <div role="dialog">{puzzle.title}</div>,
}));

import UserProfileView from './UserProfileView';

describe('UserProfileView', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  it('opens a puzzle detail when selecting a published puzzle', () => {
    render(
      <UserProfileView
        userId="user-b"
        users={[{ id: 'user-b', name: 'Beto' }]}
        puzzles={[{ id: 'puzzle-1', userId: 'user-b', title: 'Puzzle publicado' }]}
        currentUser={{ id: 'user-a', name: 'Ana' }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Abrir puzzle' }));

    expect(screen.getByRole('dialog').textContent).toBe('Puzzle publicado');
  });

  it('opens and closes the profile photo preview', () => {
    render(
      <UserProfileView
        userId="user-b"
        users={[{ id: 'user-b', name: 'Beto', avatar: 'beto.jpg' }]}
        currentUser={{ id: 'user-a', name: 'Ana' }}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver foto de perfil ampliada' })
    );

    expect(screen.getByRole('dialog', { name: 'Foto de perfil' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Foto de perfil' })).toBeNull();
  });

  it('scrolls both public profile galleries to the same position', async () => {
    const tabsTop = 320;
    render(
      <UserProfileView
        userId="user-b"
        users={[{ id: 'user-b', name: 'Beto' }]}
        currentUser={{ id: 'user-a', name: 'Ana' }}
      />
    );
    const scrollTo = window.scrollTo;
    scrollTo.mockClear();
    vi.spyOn(screen.getByTestId('profile-gallery-tabs'), 'getBoundingClientRect')
      .mockReturnValue({ top: tabsTop });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 500 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      get: () => 1000 + Number.parseFloat(
        screen.queryByTestId('profile-scroll-spacer')?.style.height || '0'
      ),
    });
    Object.defineProperty(document.body, 'scrollHeight', {
      configurable: true,
      get: () => 1000 + Number.parseFloat(
        screen.queryByTestId('profile-scroll-spacer')?.style.height || '0'
      ),
    });

    fireEvent.click(screen.getByRole('button', { name: /Para intercambio/ }));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: /Puzzles armados/ }));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(2));

    const [tradeScroll, completedScroll] = scrollTo.mock.calls.map(
      ([options]) => options.top
    );
    expect(tradeScroll).toBe(tabsTop + 500 - 96);
    expect(completedScroll).toBe(tradeScroll);
  });
});
