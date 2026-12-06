import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, getStorageInstance } from '../firebase/config';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2400;

function containsMatchingUrl(value, urls, matches) {
  if (typeof value === 'string') {
    if (urls.has(value)) matches.add(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => containsMatchingUrl(item, urls, matches));
    return;
  }
  if (value && typeof value === 'object') {
    Object.values(value).forEach((item) =>
      containsMatchingUrl(item, urls, matches)
    );
  }
}

async function compressImageFile(file) {
  if (typeof createImageBitmap !== 'function') {
    throw new Error('Este navegador no permite reducir la imagen automáticamente.');
  }

  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('No pudimos procesar la imagen.');
    }

    let scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height)
    );
    let quality = 0.86;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) {
              resolve(result);
            } else {
              reject(new Error('No pudimos procesar la imagen.'));
            }
          },
          'image/jpeg',
          quality
        );
      });

      if (blob.size <= MAX_FILE_SIZE_BYTES && blob.size < file.size) {
        const baseName = (file.name || 'image').replace(/\.[^.]+$/, '');
        return new File([blob], `${baseName}.jpg`, {
          type: 'image/jpeg',
          lastModified: file.lastModified,
        });
      }
      if (file.size <= MAX_FILE_SIZE_BYTES && blob.size >= file.size) {
        return file;
      }

      if (quality > 0.5) {
        quality -= 0.12;
      } else {
        scale *= 0.8;
        quality = 0.82;
      }
    }
  } finally {
    bitmap.close?.();
  }

  throw new Error('No pudimos reducir la imagen al límite de 5 MB.');
}

export async function uploadImageFile(file, folder = 'puzzles') {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Tenés que iniciar sesión para subir imágenes.');
  }
  if (!file) {
    throw new Error('No se seleccionó ningún archivo.');
  }
  if (!file.type?.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen.');
  }
  const safeFolder = ['users', 'completedPuzzles'].includes(folder)
    ? folder
    : 'puzzles';
  let uploadFile = file;
  const isPuzzlePhoto =
    ['puzzles', 'completedPuzzles'].includes(safeFolder) &&
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase());
  if (
    (isPuzzlePhoto || file.size > MAX_FILE_SIZE_BYTES) &&
    typeof createImageBitmap === 'function'
  ) {
    uploadFile = await compressImageFile(file);
  }
  if (uploadFile.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('La imagen supera el límite de 5 MB.');
  }

  const cleanName = (uploadFile.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${safeFolder}/${user.uid}/${Date.now()}_${cleanName}`;
  const [storageSdk, storage] = await Promise.all([
    import('firebase/storage'),
    getStorageInstance(),
  ]);
  const storageRef = storageSdk.ref(storage, filePath);

  await storageSdk.uploadBytes(storageRef, uploadFile, {
    contentType: uploadFile.type,
  });
  return storageSdk.getDownloadURL(storageRef);
}

export async function deleteStorageImagesIfUnreferenced(userId, imageUrls) {
  if (!userId || !Array.isArray(imageUrls) || imageUrls.length === 0) return;

  const [storageSdk, storage] = await Promise.all([
    import('firebase/storage'),
    getStorageInstance(),
  ]);
  const bucket = storage.app.options.storageBucket;
  const storageRefs = new Map();
  for (const imageUrl of imageUrls) {
    let parsedUrl;
    try {
      parsedUrl = new URL(imageUrl);
    } catch {
      continue;
    }
    if (
      !bucket ||
      !['firebasestorage.googleapis.com', 'firebasestorage.app'].includes(
        parsedUrl.hostname
      ) ||
      !parsedUrl.pathname.includes(`/b/${bucket}/o/`)
    ) {
      continue;
    }
    const storageRef = storageSdk.ref(storage, imageUrl);
    if (
      [
        `puzzles/${userId}/`,
        `completedPuzzles/${userId}/`,
        `users/${userId}/`,
      ].some((prefix) => storageRef.fullPath.startsWith(prefix))
    ) {
      storageRefs.set(imageUrl, storageRef);
    }
  }

  if (storageRefs.size === 0) return;

  const [puzzleImageRefs, puzzleGalleryRefs, completedImageRefs, profileImageRefs] =
    await Promise.all([
      getDocs(query(collection(db, 'puzzles'), where('image', 'in', imageUrls))),
      Promise.all(
        imageUrls.map((imageUrl) =>
          getDocs(
            query(
              collection(db, 'puzzles'),
              where('images', 'array-contains', imageUrl)
            )
          )
        )
      ),
      getDocs(query(collection(db, 'completedPuzzles'), where('image', 'in', imageUrls))),
      getDocs(
        query(collection(db, 'publicProfiles'), where('avatar', 'in', imageUrls))
      ),
    ]);

  const referencedUrls = new Set([
    ...puzzleImageRefs.docs.map((document) => document.data().image),
    ...puzzleGalleryRefs.flatMap((page) =>
      page.docs.flatMap((document) => document.data().images || [])
    ),
    ...completedImageRefs.docs.map((document) => document.data().image),
    ...profileImageRefs.docs.map((document) => document.data().avatar),
  ]);
  const privateProfile = await getDoc(doc(db, 'users', userId));
  const privateAvatar = privateProfile.data()?.avatar;
  if (typeof privateAvatar === 'string') referencedUrls.add(privateAvatar);

  const profileImageUrls = new Set(
    Array.from(storageRefs.entries())
      .filter(([, storageRef]) =>
        storageRef.fullPath.startsWith(`users/${userId}/`)
      )
      .map(([imageUrl]) => imageUrl)
  );
  if (profileImageUrls.size > 0) {
    const snapshots = await Promise.all(
      ['trades', 'proposals'].flatMap((collectionName) => [
        getDocs(
          query(
            collection(db, collectionName),
            where('senderId', '==', userId)
          )
        ),
        getDocs(
          query(
            collection(db, collectionName),
            where('receiverId', '==', userId)
          )
        ),
      ])
    );
    snapshots.forEach((snapshot) =>
      snapshot.docs.forEach((document) =>
        containsMatchingUrl(
          document.data(),
          profileImageUrls,
          referencedUrls
        )
      )
    );
  }

  await Promise.all(
    imageUrls.map(async (imageUrl) => {
      if (referencedUrls.has(imageUrl)) return;
      const storageRef = storageRefs.get(imageUrl);
      if (!storageRef) return;

      try {
        await storageSdk.deleteObject(storageRef);
      } catch (error) {
        if (error?.code !== 'storage/object-not-found') throw error;
      }
    })
  );
}