import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function ProfilePhotoModal({ src, name, onClose, t }) {
  useEffect(() => {
    if (!src) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t?.profilePhotoDialogLabel || 'Foto de perfil'}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#18181B]/80 backdrop-blur-xs p-4 animate-fade-in"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t?.closeModal || 'Cerrar'}
        className="absolute top-4 right-4 rounded-full bg-white/95 p-2 text-[#18181B] shadow-lg"
      >
        <X className="h-5 w-5" />
      </button>
      <img
        src={src}
        alt={name || ''}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[85vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
      />
    </div>
  );
}
