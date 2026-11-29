import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ProfileAccountSection from './ProfileAccountSection';

describe('ProfileAccountSection feedback form', () => {
  it('submits the selected category and message through its handler', async () => {
    const onSendFeedback = vi.fn().mockResolvedValue(undefined);

    render(
      <ProfileAccountSection
        currentUser={{ id: 'user-a' }}
        onSendFeedback={onSendFeedback}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ver opciones' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Sugerencias o consultas' })
    );
    fireEvent.change(
      screen.getByPlaceholderText(
        'Escribí tu idea, duda o detalle del problema...'
      ),
      { target: { value: 'Please add a puzzle search filter.' } }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      expect(onSendFeedback).toHaveBeenCalledWith({
        type: 'suggestion',
        message: 'Please add a puzzle search filter.',
      });
    });
    expect(screen.getByText('¡Gracias! Recibimos tu mensaje.')).toBeTruthy();
  });
});
