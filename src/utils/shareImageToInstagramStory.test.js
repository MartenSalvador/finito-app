import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canSharePreparedImage,
  prepareImageToShare,
  sharePreparedImage,
} from './shareImageToInstagramStory';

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
  restoreDescriptor(navigator, 'share', originalShare);
  restoreDescriptor(navigator, 'canShare', originalCanShare);
  restoreDescriptor(URL, 'createObjectURL', originalCreateObjectURL);
  restoreDescriptor(URL, 'revokeObjectURL', originalRevokeObjectURL);
});

describe('Instagram Story image sharing', () => {
  it('prepares an image file without opening the share sheet', async () => {
    const share = vi.fn();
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

    const file = await prepareImageToShare(
      'https://storage.example/puzzle.png'
    );

    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('finito-puzzle.png');
    expect(file.type).toBe('image/png');
    expect(share).not.toHaveBeenCalled();
  });

  it('opens the device share sheet for a prepared image file', async () => {
    const file = new File(['image'], 'finito-puzzle.png', {
      type: 'image/png',
    });
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: canShare,
    });

    expect(canSharePreparedImage(file)).toBe(true);
    await expect(
      sharePreparedImage(file, {
        title: 'Puzzle terminado',
        text: 'Compartí mi puzzle.',
      })
    ).resolves.toBe('shared');

    expect(share).toHaveBeenCalledWith({
      files: [file],
      title: 'Puzzle terminado',
      text: 'Compartí mi puzzle.',
    });
  });

  it('downloads the image when the browser cannot share files', async () => {
    const file = new File(['image'], 'finito-puzzle.jpg', {
      type: 'image/jpeg',
    });
    const createObjectURL = vi.fn(() => 'blob:story-image');
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    await expect(sharePreparedImage(file, {})).resolves.toBe('downloaded');

    expect(click).toHaveBeenCalledOnce();
    expect(click.mock.contexts[0].download).toBe('finito-puzzle.jpg');
    expect(createObjectURL).toHaveBeenCalledOnce();
  });

  it('reports a failed image request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
      })
    );

    await expect(
      prepareImageToShare('https://storage.example/forbidden.jpg')
    ).rejects.toThrow('No se pudo cargar la imagen (403).');
  });
});
