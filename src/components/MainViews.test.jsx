import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import MainViews from './MainViews';

describe('MainViews profile navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('scrolls back to the top when Profile is selected again', () => {
    const scrollTo = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => {});
    const props = {
      activeTab: 'profile',
      currentUser: null,
      puzzles: [],
      badgesCatalog: [],
      profileNavigationVersion: 0,
    };

    const { rerender } = render(<MainViews {...props} />);
    expect(scrollTo).toHaveBeenCalledTimes(1);

    rerender(
      <MainViews {...props} profileNavigationVersion={1} />
    );

    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith({
      top: 0,
      behavior: 'smooth',
    });
  });
});
