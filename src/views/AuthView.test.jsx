import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInWithEmailAndPasswordMock = vi.hoisted(() => vi.fn());

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: vi.fn(),
  signInWithEmailAndPassword: signInWithEmailAndPasswordMock,
  updateProfile: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  serverTimestamp: vi.fn(),
  setDoc: vi.fn(),
}));

vi.mock('../firebase/config', () => ({ auth: {}, db: {} }));

import AuthView from './AuthView';

describe('AuthView registration from an unknown login', () => {
  beforeEach(() => {
    signInWithEmailAndPasswordMock.mockReset().mockRejectedValue({
      code: 'auth/user-not-found',
    });
  });

  it('starts at the required name and age steps while retaining entered credentials', async () => {
    render(<AuthView asModal initialMode="login" />);

    fireEvent.change(screen.getByPlaceholderText('tu@correo.com'), {
      target: { value: 'new-user@example.test' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tu contraseña'), {
      target: { value: 'TestPassword123' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Ingresar' })[1]);

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Crear cuenta con este correo',
      })
    );

    expect(await screen.findByText('Paso 1 de 5')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Ej: Martín Salvador'), {
      target: { value: 'Test User' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    fireEvent.change(document.querySelector('input[type="date"]'), {
      target: { value: '1995-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    fireEvent.change(screen.getByPlaceholderText('Ej: Delmenhorst'), {
      target: { value: 'Mendoza' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('tu@correo.com').value).toBe(
        'new-user@example.test'
      );
    });
  });
});
