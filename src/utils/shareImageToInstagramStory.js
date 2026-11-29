export async function prepareImageToShare(imageUrl) {
  if (!imageUrl) {
    throw new Error('No hay una imagen disponible para compartir.');
  }

  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`No se pudo cargar la imagen (${response.status}).`);
  }

  const blob = await response.blob();
  const type = blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  const extension = type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  return new File([blob], `finito-puzzle.${extension}`, { type });
}

export function canSharePreparedImage(file) {
  return Boolean(
    file &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

export function downloadPreparedImage(file) {
  const downloadUrl = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export function sharePreparedImage(file, { title, text }) {
  if (!canSharePreparedImage(file)) {
    downloadPreparedImage(file);
    return Promise.resolve('downloaded');
  }

  return Promise.resolve(
    navigator.share({ files: [file], title, text })
  ).then(() => 'shared');
}
