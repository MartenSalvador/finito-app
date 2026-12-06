import { useEffect, useState } from 'react';
import { setAnalyticsConsent } from '../firebase/config';

const CONSENT_STORAGE_KEY = 'finito_analytics_consent_v1';

function readConsent() {
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    return null;
  }
}

export default function AnalyticsConsentBanner({ t }) {
  const [consent, setConsent] = useState(readConsent);
  const [isOpen, setIsOpen] = useState(consent === null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!consent) return;
    setAnalyticsConsent(consent === 'accepted').catch((analyticsError) => {
      console.error('Error aplicando el consentimiento de Analytics:', analyticsError);
      setError(
        t?.analyticsConsentApplyError ||
          'No se pudo aplicar la preferencia de Analytics. La recolección sigue desactivada.'
      );
    });
  }, [consent, t]);

  const chooseConsent = async (nextConsent) => {
    setError('');
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, nextConsent);
    } catch (storageError) {
      console.error('No se pudo guardar la preferencia de Analytics:', storageError);
      setConsent(nextConsent);
      setIsOpen(false);
      setError(
        t?.analyticsConsentStorageError ||
          'No se pudo guardar tu preferencia en este navegador.'
      );
      return;
    }
    setConsent(nextConsent);
    setIsOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('');
          setIsOpen(true);
        }}
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-3 z-40 rounded-full border border-[#E5E0F5] bg-white/95 px-3 py-2 text-[10px] font-bold text-[#5B3DF5] shadow-sm sm:right-5"
      >
        {t?.privacyPreferences || 'Privacidad'}
      </button>
      {isOpen && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-labelledby="analytics-consent-title"
          className="fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 mx-auto max-w-lg rounded-2xl border border-[#E5E0F5] bg-white p-4 shadow-2xl sm:left-auto sm:right-5"
        >
          <h2 id="analytics-consent-title" className="text-sm font-extrabold text-[#18181B]">
            {t?.analyticsConsentTitle || 'Preferencias de privacidad'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">
            {t?.analyticsConsentDescription ||
              'Firebase Analytics ayuda a entender el uso de Finito. No se activa hasta que lo autorices; podés cambiar esta decisión cuando quieras.'}
          </p>
          {error && (
            <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>
          )}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => chooseConsent('rejected')}
              className="rounded-full border border-[#E5E0F5] px-3 py-2 text-xs font-bold text-[#18181B]"
            >
              {t?.analyticsConsentReject || 'Rechazar Analytics'}
            </button>
            <button
              type="button"
              onClick={() => chooseConsent('accepted')}
              className="rounded-full bg-[#5B3DF5] px-3 py-2 text-xs font-bold text-white"
            >
              {t?.analyticsConsentAccept || 'Aceptar Analytics'}
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
