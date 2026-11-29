import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const uploadImageFileMock = vi.hoisted(() => vi.fn());

vi.mock('../../utils/storageHelpers', () => ({
  uploadImageFile: uploadImageFileMock,
}));

import ProfileHeaderCard from './ProfileHeaderCard';

describe('ProfileHeaderCard avatar upload', () => {
  beforeEach(() => {
    uploadImageFileMock.mockReset();
    uploadImageFileMock.mockResolvedValue(
      'https://storage.example.com/users/user-a/avatar.jpg'
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:profile-preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  it('uploads a selected profile photo to Storage before updating the profile', async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue();
    render(
      <ProfileHeaderCard
        currentUser={{ id: 'user-a', name: 'Ana', city: 'Bremen' }}
        onUpdateProfile={onUpdateProfile}
      />
    );

    fireEvent.click(screen.getByTitle('Editar perfil'));
    const photo = new File(['image'], 'avatar.png', { type: 'image/png' });
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [photo] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalledOnce());
    expect(uploadImageFileMock).toHaveBeenCalledWith(photo, 'users');
    expect(onUpdateProfile.mock.calls[0][0].avatar).toBe(
      'https://storage.example.com/users/user-a/avatar.jpg'
    );
    expect(onUpdateProfile.mock.calls[0][0].avatar).not.toContain('data:image');
  });
});
