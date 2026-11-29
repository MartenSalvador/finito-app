import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
}));
vi.mock('../../firebase/config', () => ({ auth: {}, db: {} }));

import AuthLoginForm from './AuthLoginForm';

describe('AuthLoginForm', () => {
  it('focuses the email input when the login form opens', () => {
    render(<AuthLoginForm />);

    expect(document.activeElement).toBe(
      screen.getByPlaceholderText('tu@correo.com')
    );
  });
});
