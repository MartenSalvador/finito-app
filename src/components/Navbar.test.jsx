import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Navbar from './Navbar';

describe('Navbar profile button', () => {
  it('shows the signed-in user avatar beside their name', () => {
    render(
      <Navbar
        currentUser={{ id: 'user-a', name: 'Ana', avatar: 'ana-profile.jpg' }}
        isLoggedIn
        setActiveTab={vi.fn()}
        activeTab="explore"
        lang="es"
        setLang={vi.fn()}
      />
    );

    const profileButton = screen.getByRole('button', { name: 'Perfil: Ana' });
    expect(within(profileButton).getByRole('img').getAttribute('src')).toBe(
      'ana-profile.jpg'
    );
  });
});
