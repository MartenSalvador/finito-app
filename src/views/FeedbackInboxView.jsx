import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  updateDoc,
} from 'firebase/firestore';
import { Check, Loader2, MessageSquare, RefreshCw } from 'lucide-react';
import { db } from '../firebase/config';

const PAGE_SIZE = 30;

const STATUS_OPTIONS = [
  { value: 'new', label: 'Nueva' },
  { value: 'in_progress', label: 'En revisión' },
  { value: 'resolved', label: 'Resuelta' },
];

const TYPE_LABELS = {
  suggestion: 'Sugerencia',
  question: 'Consulta',
  bug: 'Problema técnico',
};

function formatCreatedAt(value) {
  const date =
    value && typeof value.toDate === 'function'
      ? value.toDate()
      : value instanceof Date
        ? value
        : null;
  return date
    ? new Intl.DateTimeFormat('es', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
    : 'Fecha no disponible';
}

export default function FeedbackInboxView({ t }) {
  const [feedback, setFeedback] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const cursorRef = useRef(null);
  const loadingRef = useRef(false);

  useEffect(() => {
    const feedbackQuery = query(
      collection(db, 'feedback'),
      orderBy('createdAt', 'desc'),
      limit(PAGE_SIZE)
    );

    return onSnapshot(
      feedbackQuery,
      (snapshot) => {
        const page = snapshot.docs.map((document) => ({
          id: document.id,
          ...document.data(),
        }));
        if (!cursorRef.current && snapshot.docs.length > 0) {
          cursorRef.current = snapshot.docs[snapshot.docs.length - 1];
        }
        setHasMore(snapshot.docs.length === PAGE_SIZE);
        setFeedback((previous) => {
          const firstPageIds = new Set(page.map((item) => item.id));
          return [
            ...page,
            ...previous.filter((item) => !firstPageIds.has(item.id)),
          ];
        });
      },
      (error) => {
        console.error('Error cargando la bandeja de sugerencias:', error);
        setErrorMessage(
          t?.feedbackInboxLoadError ||
            'No se pudieron cargar los mensajes. Revisá que tu cuenta tenga el permiso de administrador.'
        );
      }
    );
  }, [t]);

  const loadMore = async () => {
    if (!hasMore || !cursorRef.current || loadingRef.current) return;
    loadingRef.current = true;
    setIsLoadingMore(true);
    setErrorMessage('');
    try {
      const nextPage = await getDocs(
        query(
          collection(db, 'feedback'),
          orderBy('createdAt', 'desc'),
          startAfter(cursorRef.current),
          limit(PAGE_SIZE)
        )
      );
      if (nextPage.docs.length > 0) {
        cursorRef.current = nextPage.docs[nextPage.docs.length - 1];
        const nextItems = nextPage.docs.map((document) => ({
          id: document.id,
          ...document.data(),
        }));
        setFeedback((previous) => {
          const existingIds = new Set(previous.map((item) => item.id));
          return [
            ...previous,
            ...nextItems.filter((item) => !existingIds.has(item.id)),
          ];
        });
      }
      setHasMore(nextPage.docs.length === PAGE_SIZE);
    } catch (error) {
      console.error('Error cargando más sugerencias:', error);
      setErrorMessage(
        t?.feedbackInboxLoadError || 'No se pudieron cargar más mensajes.'
      );
    } finally {
      loadingRef.current = false;
      setIsLoadingMore(false);
    }
  };

  const updateStatus = async (item, status) => {
    if (item.status === status || updatingId) return;
    setUpdatingId(item.id);
    setErrorMessage('');
    try {
      await updateDoc(doc(db, 'feedback', item.id), { status });
      setFeedback((previous) =>
        previous.map((entry) =>
          entry.id === item.id ? { ...entry, status } : entry
        )
      );
    } catch (error) {
      console.error('Error actualizando el estado de la sugerencia:', error);
      setErrorMessage(
        t?.feedbackInboxUpdateError || 'No se pudo actualizar el estado.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="feedback-inbox-title">
      <header className="flex items-start gap-3 rounded-3xl border border-[#E5E0F5] bg-white p-5 shadow-sm">
        <span className="rounded-2xl bg-[#F5F3FF] p-3 text-[#5B3DF5]">
          <MessageSquare className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1
            id="feedback-inbox-title"
            className="text-xl font-extrabold text-[#18181B]"
          >
            {t?.feedbackInbox || 'Sugerencias y consultas'}
          </h1>
          <p className="mt-1 text-xs text-[#6B7280]">
            {t?.feedbackInboxDescription ||
              'Mensajes enviados por usuarios. Solo las cuentas autorizadas pueden ver esta bandeja.'}
          </p>
        </div>
      </header>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </p>
      )}

      {feedback.length === 0 && !errorMessage ? (
        <div className="rounded-3xl border border-[#E5E0F5] bg-white py-14 text-center text-sm text-[#6B7280]">
          {t?.feedbackInboxEmpty || 'Todavía no hay mensajes.'}
        </div>
      ) : (
        <div className="space-y-3">
          {feedback.map((item) => (
            <article
              key={item.id}
              className="space-y-3 rounded-3xl border border-[#E5E0F5] bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#FFD43B] px-3 py-1 text-xs font-extrabold text-[#18181B]">
                    {TYPE_LABELS[item.type] || item.type || 'Mensaje'}
                  </span>
                  <span className="text-xs text-[#6B7280]">
                    {formatCreatedAt(item.createdAt)}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#6B7280]">
                  <span className="sr-only">
                    {t?.feedbackStatus || 'Estado'}
                  </span>
                  <select
                    value={STATUS_OPTIONS.some((option) => option.value === item.status) ? item.status : 'new'}
                    disabled={updatingId === item.id}
                    onChange={(event) => updateStatus(item, event.target.value)}
                    className="rounded-full border border-[#E5E0F5] bg-[#F5F3FF] px-3 py-2 text-xs font-bold text-[#18181B] disabled:opacity-60"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {t?.[`feedbackStatus_${option.value}`] || option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#18181B]">
                {item.message}
              </p>
              <p className="text-[11px] text-[#6B7280]">
                {t?.feedbackSender || 'Usuario'}: {item.userId || '—'}
              </p>
              {updatingId === item.id && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t?.saving || 'Guardando...'}
                </span>
              )}
              {item.status === 'resolved' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-700">
                  <Check className="h-3.5 w-3.5" />
                  {t?.feedbackResolved || 'Resuelta'}
                </span>
              )}
            </article>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={isLoadingMore}
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E0F5] bg-white px-5 py-2.5 text-xs font-bold text-[#5B3DF5] hover:bg-[#F5F3FF] disabled:opacity-60"
          >
            {isLoadingMore ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {isLoadingMore
              ? t?.loading || 'Cargando...'
              : t?.loadMore || 'Cargar más'}
          </button>
        </div>
      )}
    </section>
  );
}
