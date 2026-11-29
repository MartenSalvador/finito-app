import { useState } from 'react';
import { Share2, Loader2 } from 'lucide-react';
import {
  canSharePreparedImage,
  downloadPreparedImage,
  prepareImageToShare,
  sharePreparedImage,
} from '../utils/shareImageToInstagramStory';

export default function PuzzleShareButton({
  imageUrl,
  title,
  text,
  t,
  compact = false,
}) {
  const [activeAction, setActiveAction] = useState('');
  const [feedback, setFeedback] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [preparedFile, setPreparedFile] = useState(null);
  const [canShare, setCanShare] = useState(false);

  const handleToggleMenu = (event) => {
    event.stopPropagation();
    setMenuOpen((open) => !open);
    setFeedback('');
  };

  const handleShareImage = async (event) => {
    event.stopPropagation();
    if (activeAction) return;
    setActiveAction('image');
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
        console.error('No se pudo compartir la foto del puzzle:', error);
        setFeedback(
          t?.instagramStoryShareError ||
            'No se pudo preparar la foto. Revisá tu conexión e intentá de nuevo.'
        );
      }
    } finally {
      setActiveAction('');
    }
  };

  const handleShareLink = async (event) => {
    event.stopPropagation();
    if (activeAction) return;
    setActiveAction('link');
    setFeedback('');

    const shareUrl = window.location.href;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, text, url: shareUrl });
        setFeedback(t?.linkShared || 'Se compartió el enlace.');
        return;
      }

      if (!navigator.clipboard?.writeText) {
        throw new Error('El navegador no permite compartir ni copiar el enlace.');
      }
      await navigator.clipboard.writeText(`${text || title || 'Puzzle'} ${shareUrl}`);
      setFeedback(t?.linkCopied || 'Enlace copiado.');
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error('No se pudo compartir el enlace del puzzle:', error);
        setFeedback(
          t?.shareError || 'No se pudo compartir el enlace. Intentá nuevamente.'
        );
      }
    } finally {
      setActiveAction('');
    }
  };

  return (
    <div
      className="relative flex flex-col items-end gap-1"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        disabled={Boolean(activeAction)}
        onClick={handleToggleMenu}
        aria-expanded={menuOpen}
        aria-haspopup="true"
        aria-label={t?.share || 'Compartir'}
        title={t?.share || 'Compartir'}
        className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E5E0F5] bg-white text-[#5B3DF5] transition-all duration-200 hover:bg-[#EBE7FF] active:scale-90 disabled:opacity-60 ${
          compact ? 'px-2 py-1 text-[10px] font-bold' : 'px-2.5 py-1.5 text-xs font-bold'
        }`}
      >
        <Share2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>{t?.share || 'Compartir'}</span>
      </button>
      {menuOpen && (
        <div className="mt-1 flex min-w-48 flex-col overflow-hidden rounded-xl border border-[#E5E0F5] bg-white p-1 shadow-lg">
          <button
            type="button"
            disabled={!imageUrl || Boolean(activeAction)}
            onClick={handleShareImage}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#18181B] hover:bg-[#F5F3FF] disabled:opacity-50"
          >
            {activeAction === 'image' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Share2 className="h-4 w-4 text-[#5B3DF5]" />
            )}
            {preparedFile
              ? canShare
                ? t?.instagramStoryOpenShare || 'Abrir opciones de compartir'
                : t?.instagramStoryDownload || 'Descargar para Instagram'
              : t?.instagramStoryShare || 'Historia de Instagram'}
          </button>
          <button
            type="button"
            disabled={Boolean(activeAction)}
            onClick={handleShareLink}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#18181B] hover:bg-[#F5F3FF] disabled:opacity-50"
          >
            {activeAction === 'link' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Share2 className="h-4 w-4 text-[#5B3DF5]" />
            )}
            {t?.shareLink || 'Compartir enlace'}
          </button>
        </div>
      )}
      {feedback && (
        <span role="status" className="max-w-48 text-right text-[10px] text-[#6B7280]">
          {feedback}
        </span>
      )}
    </div>
  );
}
