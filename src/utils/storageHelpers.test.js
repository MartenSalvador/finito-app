import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getDownloadURLMock = vi.hoisted(() => vi.fn());
const refMock = vi.hoisted(() => vi.fn());
const uploadBytesMock = vi.hoisted(() => vi.fn());
const deleteObjectMock = vi.hoisted(() => vi.fn());
const collectionMock = vi.hoisted(() => vi.fn());
const docMock = vi.hoisted(() => vi.fn());
const getDocMock = vi.hoisted(() => vi.fn());
const getDocsMock = vi.hoisted(() => vi.fn());
const queryMock = vi.hoisted(() => vi.fn());
const whereMock = vi.hoisted(() => vi.fn());
const storageMock = vi.hoisted(() => ({
  app: { options: { storageBucket: 'test-bucket' } },
}));
let originalCanvasToBlob;

vi.mock('firebase/storage', () => ({
  deleteObject: deleteObjectMock,
  getDownloadURL: getDownloadURLMock,
  ref: refMock,
  uploadBytes: uploadBytesMock,
}));
vi.mock('firebase/firestore', () => ({
  collection: collectionMock,
  doc: docMock,
  getDoc: getDocMock,
  getDocs: getDocsMock,
  query: queryMock,
  where: whereMock,
}));

vi.mock('../firebase/config', () => ({
  auth: { currentUser: { uid: 'user-a' } },
  db: {},
  getStorageInstance: vi.fn(async () => storageMock),
}));

import {
  deleteStorageImagesIfUnreferenced,
  uploadImageFile,
} from './storageHelpers';

describe('image storage uploads', () => {
  beforeEach(() => {
    originalCanvasToBlob = HTMLCanvasElement.prototype.toBlob;
    refMock.mockReset();
    refMock.mockImplementation((_, path) => ({
      fullPath: path.startsWith('https://')
        ? 'users/user-a/avatar.jpg'
        : path,
    }));
    uploadBytesMock.mockReset();
    uploadBytesMock.mockResolvedValue();
    getDownloadURLMock.mockReset();
    getDownloadURLMock.mockResolvedValue('https://storage.example/image.jpg');
    deleteObjectMock.mockReset().mockResolvedValue();
    collectionMock.mockReset().mockImplementation((_, collectionName) => ({
      collectionName,
    }));
    docMock.mockReset().mockReturnValue({});
    getDocMock.mockReset().mockResolvedValue({ data: () => ({}) });
    getDocsMock.mockReset().mockResolvedValue({ docs: [] });
    queryMock.mockReset().mockImplementation((collection, ...constraints) => ({
      collection,
      constraints,
    }));
    whereMock.mockReset().mockImplementation((...args) => args);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalCanvasToBlob) {
      Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
        configurable: true,
        value: originalCanvasToBlob,
      });
    } else {
      delete HTMLCanvasElement.prototype.toBlob;
    }
  });

  it('stores completed gallery images in the matching user folder', async () => {
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });

    await expect(uploadImageFile(file, 'completedPuzzles')).resolves.toBe(
      'https://storage.example/image.jpg'
    );

    expect(refMock).toHaveBeenCalledWith(
      storageMock,
      expect.stringMatching(/^completedPuzzles\/user-a\/\d+_photo\.jpg$/)
    );
    expect(uploadBytesMock).toHaveBeenCalledWith(
      expect.objectContaining({ fullPath: expect.stringContaining('completedPuzzles/user-a/') }),
      file,
      { contentType: 'image/jpeg' }
    );
  });

  it('compresses oversized completed gallery images before uploading', async () => {
    const file = new File(['large image'], 'photo.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 6 * 1024 * 1024 });
    const compressedBlob = new Blob(['compressed'], { type: 'image/jpeg' });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 4000,
        height: 3000,
        close: vi.fn(),
      })
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: vi.fn((callback) => callback(compressedBlob)),
    });

    await uploadImageFile(file, 'completedPuzzles');

    const uploadedFile = uploadBytesMock.mock.calls[0][1];
    expect(uploadedFile.type).toBe('image/jpeg');
    expect(uploadedFile.size).toBeLessThan(5 * 1024 * 1024);
    expect(uploadBytesMock.mock.calls[0][2]).toEqual({ contentType: 'image/jpeg' });
  });

  it('compresses oversized profile photos before uploading', async () => {
    const file = new File(['large image'], 'avatar.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 6 * 1024 * 1024 });
    const compressedBlob = new Blob(['compressed'], { type: 'image/jpeg' });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 3000,
        height: 3000,
        close: vi.fn(),
      })
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: vi.fn((callback) => callback(compressedBlob)),
    });

    await uploadImageFile(file, 'users');

    expect(refMock).toHaveBeenCalledWith(
      storageMock,
      expect.stringMatching(/^users\/user-a\/\d+_avatar\.jpg$/)
    );
    expect(uploadBytesMock.mock.calls[0][1].type).toBe('image/jpeg');
    expect(uploadBytesMock.mock.calls[0][1].size).toBeLessThan(5 * 1024 * 1024);
  });

  it('compresses oversized exchange puzzle photos before uploading', async () => {
    const file = new File(['large image'], 'puzzle.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 6 * 1024 * 1024 });
    const compressedBlob = new Blob(['compressed'], { type: 'image/jpeg' });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 4000,
        height: 3000,
        close: vi.fn(),
      })
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: vi.fn((callback) => callback(compressedBlob)),
    });

    await uploadImageFile(file, 'puzzles');

    expect(refMock).toHaveBeenCalledWith(
      storageMock,
      expect.stringMatching(/^puzzles\/user-a\/\d+_puzzle\.jpg$/)
    );
    expect(uploadBytesMock.mock.calls[0][1].type).toBe('image/jpeg');
    expect(uploadBytesMock.mock.calls[0][1].size).toBeLessThan(5 * 1024 * 1024);
  });

  it('resizes puzzle photos under the size limit and uploads the smaller JPEG', async () => {
    const file = new File(['original'], 'puzzle.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 2 * 1024 * 1024 });
    const compressedBlob = new Blob(['compressed'], { type: 'image/jpeg' });
    const closeBitmap = vi.fn();
    let canvasSize;
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 4000,
        height: 3000,
        close: closeBitmap,
      })
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: vi.fn(function (callback) {
        canvasSize = [this.width, this.height];
        callback(compressedBlob);
      }),
    });

    await uploadImageFile(file, 'puzzles');

    const uploadedFile = uploadBytesMock.mock.calls[0][1];
    expect(canvasSize).toEqual([2400, 1800]);
    expect(uploadedFile.type).toBe('image/jpeg');
    expect(uploadedFile.size).toBeLessThan(file.size);
    expect(uploadedFile.name).toBe('puzzle.jpg');
    expect(closeBitmap).toHaveBeenCalledOnce();
  });

  it('keeps an already smaller puzzle image when recompression would enlarge it', async () => {
    const file = new File(['small'], 'puzzle.jpg', { type: 'image/jpeg' });
    const largerBlob = new Blob(['larger recompressed image'], {
      type: 'image/jpeg',
    });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 800,
        height: 600,
        close: vi.fn(),
      })
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: vi.fn((callback) => callback(largerBlob)),
    });

    await uploadImageFile(file, 'puzzles');

    expect(uploadBytesMock.mock.calls[0][1]).toBe(file);
  });

  it('keeps an old profile photo referenced by a proposal snapshot', async () => {
    const avatarUrl =
      'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/users%2Fuser-a%2Favatar.jpg?alt=media';
    getDocsMock.mockImplementation(async ({ collection }) =>
      collection.collectionName === 'proposals'
        ? {
            docs: [
              {
                data: () => ({
                  requestedPuzzleSnapshot: { avatar: avatarUrl },
                }),
              },
            ],
          }
        : { docs: [] }
    );

    await deleteStorageImagesIfUnreferenced('user-a', [avatarUrl]);

    expect(deleteObjectMock).not.toHaveBeenCalled();
  });

  it('deletes an owned image after confirming it has no references', async () => {
    const imageUrl =
      'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/users%2Fuser-a%2Favatar.jpg?alt=media';

    await deleteStorageImagesIfUnreferenced('user-a', [imageUrl]);

    expect(deleteObjectMock).toHaveBeenCalledWith(
      expect.objectContaining({ fullPath: 'users/user-a/avatar.jpg' })
    );
  });
});
