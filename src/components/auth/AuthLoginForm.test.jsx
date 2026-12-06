import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const sendPasswordResetEmailMock = vi.hoisted(() => vi.fn());
vi.mock('firebase/auth', () => ({
  sendPasswordResetEmail: sendPasswordResetEmailMock,
  signInWithEmailAndPassword: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
}));
vi.mock('../../firebase/config', () => ({ auth: {}, db: {} }));

import AuthLoginForm from './AuthLoginForm';

describe('AuthLoginForm', () => {
  it('sends a password reset email to the normalized address', async () => {
    sendPasswordResetEmailMock.mockReset().mockResolvedValue(undefined);
    render(<AuthLoginForm />);

    fireEvent.change(screen.getByPlaceholderText('tu@correo.com'), {
      target: { value: '  Ana@Example.test ' },
    });
    fireEvent.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }));

    expect(
      await screen.findByText(
        'Si existe una cuenta con ese correo, recibirás instrucciones para restablecer la contraseña.'
      )
    ).toBeTruthy();
    expect(sendPasswordResetEmailMock).toHaveBeenCalledWith(
      {},
      'ana@example.test'
    );
  });

  it('focuses the email input when the login form opens', () => {
    render(<AuthLoginForm />);

    expect(document.activeElement).toBe(
      screen.getByPlaceholderText('tu@correo.com')
    );
  });
});
