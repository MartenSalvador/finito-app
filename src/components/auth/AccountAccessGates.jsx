import { useState } from 'react';
import {
  reload,
  sendEmailVerification,
} from 'firebase/auth';
import {
  Timestamp,
  deleteField,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Check, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { auth, db } from '../../firebase/config';
import { CURRENT_TERMS_VERSION } from '../../utils/legalVersion';
import { toPublicProfile } from '../../utils/profileHelpers';

function parseBirthDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toISOString().slice(0, 10) === value ? date : null;
}

function initialBirthDate(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value.toDate === 'function') {
    return value.toDate().toISOString().slice(0, 10);
  }
  return '';
}

export function EmailVerificationGate({ email, onVerified, onLogout, t }) {
  const [isSending, setIsSending] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const resendEmail = async () => {
    const user = auth.currentUser;
    if (!user || isSending) return;
    setIsSending(true);
    setError('');
    setNotice('');
    try {
      await sendEmailVerification(user);
      setNotice(t?.verificationEmailSent || 'Enviamos un nuevo enlace de verificación.');
    } catch (sendError) {
      console.error('Error enviando verificación de correo:', sendError);
      setError(
        sendError?.code === 'auth/too-many-requests'
          ? t?.verificationRateLimit || 'Esperá unos minutos antes de volver a intentarlo.'
          : t?.verificationEmailError || 'No se pudo enviar el correo. Intentá nuevamente.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const checkVerification = async () => {
    const user = auth.currentUser;
    if (!user || isChecking) return;
    setIsChecking(true);
    setError('');
    setNotice('');
    try {
      await reload(user);
      await user.getIdToken(true);
      if (!auth.currentUser?.emailVerified) {
        setNotice(
          t?.verificationStillPending ||
            'Todavía no figura como verificado. Abrí el enlace del correo y volvé a intentar.'
        );
        return;
      }
      await onVerified(auth.currentUser);
    } catch (checkError) {
      console.error('Error comprobando la verificación de correo:', checkError);
      setError(
        checkError?.message ||
          t?.verificationCheckError ||
          'No se pudo comprobar el correo. Intentá nuevamente.'
      );
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#18181B]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-verification-title"
    >
      <section className="w-full max-w-md space-y-5 rounded-3xl border border-[#E5E0F5] bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="rounded-2xl bg-[#F5F3FF] p-3 text-[#5B3DF5]">
            <MailCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 id="email-verification-title" className="text-lg font-extrabold">
              {t?.verifyEmailTitle || 'Verificá tu correo'}
            </h1>
            <p className="mt-1 break-all text-sm text-[#6B7280]">{email}</p>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-[#6B7280]">
          {t?.verifyEmailDescription ||
            'Para usar las publicaciones, propuestas y mensajes, confirmá tu correo desde el enlace que te enviamos.'}
        </p>
        {notice && (
          <p role="status" className="rounded-xl bg-[#F5F3FF] p-3 text-sm text-[#18181B]">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={resendEmail}
            disabled={isSending || isChecking}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E5E0F5] bg-[#F5F3FF] px-4 py-3 text-sm font-bold disabled:opacity-60"
          >
            {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {t?.resendVerification || 'Reenviar correo'}
          </button>
          <button
            type="button"
            onClick={checkVerification}
            disabled={isChecking || isSending}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#5B3DF5] px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {isChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {t?.checkVerification || 'Ya verifiqué'}
          </button>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full rounded-2xl px-4 py-2 text-sm font-semibold text-[#6B7280] hover:bg-[#F5F3FF]"
        >
          {t?.logout || 'Cerrar sesión'}
        </button>
      </section>
    </div>
  );
}

export function TermsAcceptanceGate({ currentUser, onAccepted, onLogout, t }) {
  const [birthDate, setBirthDate] = useState(() =>
    initialBirthDate(currentUser?.birthDate)
  );
  const [accepted, setAccepted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const acceptTerms = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    const parsedBirthDate = parseBirthDate(birthDate);
    if (!parsedBirthDate) {
      setError(t?.invalidBirthDateError || 'Ingresá una fecha de nacimiento válida.');
      return;
    }
    if (!accepted) {
      setError(t?.termsRequiredError || 'Tenés que aceptar los términos y la política de privacidad.');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      const birthDateTimestamp = Timestamp.fromDate(parsedBirthDate);
      const acceptedAt = new Date().toISOString();
      await updateDoc(doc(db, 'users', currentUser.id), {
        birthDate: birthDateTimestamp,
        acceptedTermsAt: serverTimestamp(),
        acceptedTermsVersion: CURRENT_TERMS_VERSION,
      });
      const nextUser = {
        ...currentUser,
        birthDate: birthDateTimestamp,
        acceptedTermsAt: acceptedAt,
        acceptedTermsVersion: CURRENT_TERMS_VERSION,
      };
      await setDoc(
        doc(db, 'publicProfiles', currentUser.id),
        {
          ...toPublicProfile(nextUser),
          cp: deleteField(),
          lat: deleteField(),
          lon: deleteField(),
        },
        { merge: true }
      );
      onAccepted(nextUser);
    } catch (saveError) {
      console.error('Error guardando la aceptación de términos:', saveError);
      setError(
        saveError?.code === 'permission-denied'
          ? t?.termsSavePermissionError ||
              'No se pudo validar la fecha o la aceptación. Revisá los datos e intentá otra vez.'
          : t?.termsSaveError || 'No se pudo guardar la aceptación. Intentá nuevamente.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const termsPoints = [t?.termsPoint1, t?.termsPoint2, t?.termsPoint3, t?.termsPoint4].filter(Boolean);
  const privacyPoints = [t?.privacyPoint1, t?.privacyPoint2, t?.privacyPoint3, t?.privacyPoint4].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#18181B]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-acceptance-title"
    >
      <form
        onSubmit={acceptTerms}
        className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-3xl border border-[#E5E0F5] bg-white p-5 shadow-2xl sm:p-7"
      >
        <h1 id="terms-acceptance-title" className="text-xl font-extrabold">
          {t?.termsUpdateTitle || 'Confirmá los términos y tu edad'}
        </h1>
        <p className="text-sm leading-relaxed text-[#6B7280]">
          {t?.termsUpdateDescription ||
            'Para seguir usando las funciones de la cuenta, revisá y aceptá los términos y la política de privacidad vigentes.'}
        </p>
        <label className="block space-y-1.5 text-xs font-bold text-[#6B7280]">
          <span>{t?.birthDateLabel || 'Fecha de nacimiento'}</span>
          <input
            type="date"
            value={birthDate}
            onChange={(event) => {
              setBirthDate(event.target.value);
              setError('');
            }}
            className="w-full rounded-2xl border border-[#E5E0F5] bg-[#F5F3FF] px-4 py-3 text-sm text-[#18181B]"
            required
          />
        </label>
        <section className="space-y-2 rounded-2xl border border-[#E5E0F5] bg-[#F5F3FF]/60 p-4">
          <h2 className="font-extrabold">{t?.termsTitle || 'Términos y condiciones'}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#18181B]">
            {termsPoints.map((point) => <li key={point}>{point}</li>)}
          </ul>
        </section>
        <section className="space-y-2 rounded-2xl border border-[#E5E0F5] bg-[#F5F3FF]/60 p-4">
          <h2 className="font-extrabold">{t?.privacyTitle || 'Política de privacidad'}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#18181B]">
            {privacyPoints.map((point) => <li key={point}>{point}</li>)}
          </ul>
        </section>
        <label className="flex items-start gap-2.5 rounded-2xl border border-[#E5E0F5] p-3 text-xs leading-relaxed">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => {
              setAccepted(event.target.checked);
              setError('');
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#5B3DF5]"
          />
          <span>
            {t?.termsReacceptLabel ||
              'Confirmo que soy mayor de 18 años y acepto los términos y la política de privacidad vigentes.'}
          </span>
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onLogout}
            disabled={isSaving}
            className="rounded-2xl border border-[#E5E0F5] px-4 py-3 text-sm font-bold disabled:opacity-60"
          >
            {t?.logout || 'Cerrar sesión'}
          </button>
          <button
            type="submit"
            disabled={isSaving || !accepted}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#5B3DF5] px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            {t?.acceptAndContinue || 'Aceptar y continuar'}
          </button>
        </div>
      </form>
    </div>
  );
}
