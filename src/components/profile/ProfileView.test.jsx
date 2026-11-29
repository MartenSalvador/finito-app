import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./ProfileHeaderCard', () => ({ default: () => null }));
vi.mock('./ProfileAccountSection', () => ({ default: () => null }));
vi.mock('./CompletedPuzzleModal', () => ({ default: () => null }));
vi.mock('../EditPuzzleModal', () => ({ default: () => null }));
vi.mock('../PuzzleDetailModal', () => ({ default: () => null }));
vi.mock('../UserTradePuzzlesGrid', () => ({
  default: () => <div data-testid="trade-puzzles-grid" />,
}));
vi.mock('./CompletedGallerySection', () => ({
  default: () => <div data-testid="completed-puzzles-gallery" />,
}));

import ProfileView from './ProfileView';

describe('ProfileView section navigation', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  it('does not scroll when opening the profile', () => {
    render(<ProfileView currentUser={{ id: 'user-a', name: 'Ana' }} />);

    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls to the trade-puzzle section when selected', async () => {
    render(<ProfileView currentUser={{ id: 'user-a', name: 'Ana' }} />);

    fireEvent.click(screen.getByRole('button', { name: /Para intercambio/ }));

    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledOnce());
    expect(window.scrollTo.mock.calls[0][0].top).toBe(0);
  });

  it('scrolls to the selected puzzle section', async () => {
    render(<ProfileView currentUser={{ id: 'user-a', name: 'Ana' }} />);

    fireEvent.click(screen.getByRole('button', { name: /Puzzles armados/ }));

    expect(await screen.findByTestId('completed-puzzles-gallery')).toBeTruthy();
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledOnce());
    expect(window.scrollTo.mock.calls[0][0].top).toBe(0);
  });

  it('uses the same scroll target for both gallery buttons', async () => {
    const tabsTop = 320;
    render(<ProfileView currentUser={{ id: 'user-a', name: 'Ana' }} />);
    vi.spyOn(screen.getByTestId('profile-gallery-tabs'), 'getBoundingClientRect').mockReturnValue({
      top: tabsTop,
    });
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
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: /Puzzles armados/ }));
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledTimes(2));

    const [tradeScroll, completedScroll] = window.scrollTo.mock.calls.map(
      ([options]) => options.top
    );
    expect(tradeScroll).toBe(tabsTop + 500 - 96);
    expect(completedScroll).toBe(tradeScroll);
    expect(screen.getByTestId('profile-scroll-spacer').style.height).toBe('524px');
  });

  it('offers a shortcut to publish a puzzle for trade', () => {
    const setActiveTab = vi.fn();
    render(
      <ProfileView
        currentUser={{ id: 'user-a', name: 'Ana' }}
        setActiveTab={setActiveTab}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Subir puzzle para intercambio' })
    );

    expect(setActiveTab).toHaveBeenCalledWith('publish');
  });
});
