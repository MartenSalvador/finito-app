import { useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { shareImageToInstagramStory } from '../utils/shareImageToInstagramStory';

export default function InstagramStoryShareButton({
  imageUrl,
  title,
  text,
  t,
  compact = false,
}) {
  const [isSharing, setIsSharing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const label = t?.instagramStoryShare || 'Historia de Instagram';

  const handleClick = async (event) => {
    event.stopPropagation();
    if (isSharing) return;

    setIsSharing(true);
    setFeedback('');
    try {
      const result = await shareImageToInstagramStory({
        imageUrl,
        title,
        text,
      });
      if (result === 'downloaded') {
        setFeedback(
          t?.instagramStoryDownloaded ||
            'Imagen descargada; abrila en Instagram para subirla a tu historia.'
        );
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error('No se pudo compartir la imagen en Instagram:', error);
        setFeedback(
          t?.instagramStoryShareError ||
            'No se pudo preparar la imagen para compartir.'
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
          compact ? 'p-2' : 'px-2.5 py-1.5 text-xs font-bold'
        }`}
      >
        {isSharing ? (
          <Loader2 className={compact ? 'w-3.5 h-3.5 animate-spin' : 'w-4 h-4 animate-spin'} />
        ) : (
          <Camera className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        )}
        <span className={compact ? 'sr-only' : 'hidden sm:inline'}>{label}</span>
      </button>
      {feedback && (
        <span role="status" className="max-w-48 text-right text-[10px] text-[#6B7280]">
          {feedback}
        </span>
      )}
    </div>
  );
}
