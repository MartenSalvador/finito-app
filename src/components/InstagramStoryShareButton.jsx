import { useState } from 'react';
import { Share2, Loader2 } from 'lucide-react';
import {
  canSharePreparedImage,
  downloadPreparedImage,
  prepareImageToShare,
  sharePreparedImage,
} from '../utils/shareImageToInstagramStory';

export default function InstagramStoryShareButton({
  imageUrl,
  title,
  text,
  t,
  compact = false,
}) {
  const [isSharing, setIsSharing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [preparedFile, setPreparedFile] = useState(null);
  const [canShare, setCanShare] = useState(false);
  const label = preparedFile
    ? canShare
      ? t?.instagramStoryOpenShare || 'Elegir Instagram'
      : t?.instagramStoryDownload || 'Descargar para Instagram'
    : t?.instagramStoryShare || 'Historia IG';

  const handleClick = async (event) => {
    event.stopPropagation();
    if (isSharing) return;

    setIsSharing(true);
    setFeedback('');
    try {
      if (preparedFile) {
        if (!canShare) {
          downloadPreparedImage(preparedFile);
          setFeedback(
            t?.instagramStoryDownloaded ||
              'Imagen descargada; abrila en Instagram para subirla a tu historia.'
          );
          return;
        }

        await sharePreparedImage(preparedFile, { title, text });
        setFeedback(
          t?.instagramStoryShared ||
            'Se abrió el menú para compartir. Elegí Instagram Stories si aparece.'
        );
        return;
      }

      const file = await prepareImageToShare(imageUrl);
      setPreparedFile(file);
      const isShareSupported = canSharePreparedImage(file);
      setCanShare(isShareSupported);
      if (isShareSupported) {
        try {
          await sharePreparedImage(file, { title, text });
          setFeedback(
            t?.instagramStoryShared ||
              'Se abrió el menú para compartir. Elegí Instagram Stories si aparece.'
          );
        } catch (error) {
          if (error?.name !== 'NotAllowedError') throw error;
          setFeedback(
            t?.instagramStoryReady ||
              'Foto lista. Tocá «Elegir Instagram» y seleccioná Historia de Instagram si aparece.'
          );
        }
      } else {
        downloadPreparedImage(file);
        setFeedback(
          t?.instagramStoryDownloaded ||
            'Este navegador no abre opciones para compartir fotos; descargué la imagen para que la subas a tu historia.'
        );
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error('No se pudo compartir la imagen en Instagram:', error);
        setFeedback(
          t?.instagramStoryShareError ||
            'No se pudo preparar o compartir la imagen. Revisá tu conexión e intentá de nuevo.'
        );
      }
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={isSharing || !imageUrl}
        onClick={handleClick}
        aria-label={label}
        title={label}
        className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E5E0F5] bg-white text-[#5B3DF5] transition-all duration-200 hover:bg-[#EBE7FF] active:scale-90 disabled:opacity-60 ${
          compact ? 'px-2 py-1 text-[10px] font-bold' : 'px-2.5 py-1.5 text-xs font-bold'
        }`}
      >
        {isSharing ? (
          <Loader2 className={compact ? 'w-3.5 h-3.5 animate-spin' : 'w-4 h-4 animate-spin'} />
        ) : (
          <Share2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        )}
        <span className="inline">{label}</span>
      </button>
      {feedback && (
        <span role="status" className="max-w-48 text-right text-[10px] text-[#6B7280]">
          {feedback}
        </span>
      )}
    </div>
  );
}
