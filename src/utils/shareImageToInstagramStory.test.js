import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareImageToInstagramStory } from './shareImageToInstagramStory';

const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
const originalCreateObjectURL = Object.getOwnPropertyDescriptor(
  URL,
  'createObjectURL'
);
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(
  URL,
  'revokeObjectURL'
);

function restoreDescriptor(target, key, descriptor) {
  if (descriptor) {
    Object.defineProperty(target, key, descriptor);
  } else {
    delete target[key];
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  restoreDescriptor(navigator, 'share', originalShare);
  restoreDescriptor(navigator, 'canShare', originalCanShare);
  restoreDescriptor(URL, 'createObjectURL', originalCreateObjectURL);
  restoreDescriptor(URL, 'revokeObjectURL', originalRevokeObjectURL);
});

describe('shareImageToInstagramStory', () => {
  it('shares the image file through the device share sheet when supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['image'], { type: 'image/png' }),
      })
    );
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: canShare,
    });

    await expect(
      shareImageToInstagramStory({
        imageUrl: 'https://storage.example/puzzle.png',
        title: 'Puzzle terminado',
        text: 'Compartí mi puzzle.',
      })
    ).resolves.toBe('shared');

    const shareData = share.mock.calls[0][0];
    expect(shareData.files[0]).toBeInstanceOf(File);
    expect(shareData.files[0].type).toBe('image/png');
    expect(shareData.title).toBe('Puzzle terminado');
    expect(canShare).toHaveBeenCalledWith({ files: shareData.files });
  });

  it('downloads the image on devices without file sharing', async () => {
    const createObjectURL = vi.fn(() => 'blob:story-image');
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['image'], { type: 'image/jpeg' }),
      })
    );
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    await expect(
      shareImageToInstagramStory({
        imageUrl: 'https://storage.example/puzzle.jpg',
        title: 'Puzzle terminado',
      })
    ).resolves.toBe('downloaded');

    expect(click).toHaveBeenCalledOnce();
    expect(click.mock.contexts[0].download).toBe('finito-puzzle.jpg');
    expect(createObjectURL).toHaveBeenCalledOnce();
  });

  it('reports a failed image request instead of claiming it was shared', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
      })
    );

    await expect(
      shareImageToInstagramStory({
        imageUrl: 'https://storage.example/forbidden.jpg',
        title: 'Puzzle',
      })
    ).rejects.toThrow('No se pudo cargar la imagen (403).');
  });
});
