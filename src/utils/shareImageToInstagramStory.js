export async function shareImageToInstagramStory({ imageUrl, title, text }) {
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
  const file = new File([blob], `finito-puzzle.${extension}`, { type });

  if (
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({ files: [file], title, text });
    return 'shared';
  }

  const downloadUrl = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  return 'downloaded';
}
