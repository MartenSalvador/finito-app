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
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { db } from '../firebase/config';

const PAGE_SIZE = 30;
const STATUS_OPTIONS = ['new', 'in_progress', 'resolved'];

function formatReportDate(value) {
  const date =
    value && typeof value.toDate === 'function'
      ? value.toDate()
      : typeof value === 'number'
        ? new Date(value)
        : value instanceof Date
          ? value
          : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
    : '';
}

export default function ReportsInboxView({ t }) {
  const [reports, setReports] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const cursorRef = useRef(null);
  const loadingRef = useRef(false);

  useEffect(() => {
    cursorRef.current = null;
    const reportsQuery = query(
      collection(db, 'reports'),
      orderBy('createdAt', 'desc'),
      limit(PAGE_SIZE)
    );

    return onSnapshot(
      reportsQuery,
      (snapshot) => {
        const page = snapshot.docs.map((document) => ({
          id: document.id,
          ...document.data(),
        }));
        cursorRef.current = snapshot.docs[snapshot.docs.length - 1] || null;
        setHasMore(snapshot.docs.length === PAGE_SIZE);
        setReports((previous) => {
          const firstPageIds = new Set(page.map((item) => item.id));
          return [
            ...page,
            ...previous.filter((item) => !firstPageIds.has(item.id)),
          ];
        });
      },
      (error) => {
        console.error('Error cargando la bandeja de denuncias:', error);
        setErrorMessage(
          t?.reportsInboxLoadError ||
            'No se pudieron cargar las denuncias. Revisá que tu cuenta tenga permiso de administrador.'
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
          collection(db, 'reports'),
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
        setReports((previous) => {
          const existingIds = new Set(previous.map((item) => item.id));
          return [
            ...previous,
            ...nextItems.filter((item) => !existingIds.has(item.id)),
          ];
        });
      }
      setHasMore(nextPage.docs.length === PAGE_SIZE);
    } catch (error) {
      console.error('Error cargando más denuncias:', error);
      setErrorMessage(
        t?.reportsInboxLoadError || 'No se pudieron cargar más denuncias.'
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
      await updateDoc(doc(db, 'reports', item.id), { status });
      setReports((previous) =>
        previous.map((entry) =>
          entry.id === item.id ? { ...entry, status } : entry
        )
      );
    } catch (error) {
      console.error('Error actualizando el estado de la denuncia:', error);
      setErrorMessage(
        t?.reportsInboxUpdateError || 'No se pudo actualizar el estado de la denuncia.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="reports-inbox-title">
      <header className="flex items-start gap-3 rounded-3xl border border-[#E5E0F5] bg-white p-5 shadow-sm">
        <span className="rounded-2xl bg-[#F5F3FF] p-3 text-[#5B3DF5]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1 id="reports-inbox-title" className="text-xl font-extrabold text-[#18181B]">
            {t?.reportsInbox || 'Denuncias'}
          </h1>
          <p className="mt-1 text-xs text-[#6B7280]">
            {t?.reportsInboxDescription ||
              'Reportes enviados por usuarios. Solo las cuentas administradoras pueden verlos.'}
          </p>
        </div>
      </header>

      {errorMessage && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </p>
      )}

      {reports.length === 0 && !errorMessage ? (
        <div className="rounded-3xl border border-[#E5E0F5] bg-white py-14 text-center text-sm text-[#6B7280]">
          {t?.reportsInboxEmpty || 'Todavía no hay denuncias.'}
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((item) => (
            <article
              key={item.id}
              className="space-y-3 rounded-3xl border border-[#E5E0F5] bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#6B7280]">
                    {formatReportDate(item.createdAt)}
                  </p>
                  <h2 className="mt-1 text-sm font-extrabold text-[#18181B]">
                    {item.reasonLabel || item.reason || '—'}
                  </h2>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#6B7280]">
                  <span className="sr-only">{t?.reportsStatus || 'Estado de denuncia'}</span>
                  <select
                    value={STATUS_OPTIONS.includes(item.status) ? item.status : 'new'}
                    disabled={updatingId === item.id}
                    onChange={(event) => updateStatus(item, event.target.value)}
                    className="rounded-full border border-[#E5E0F5] bg-[#F5F3FF] px-3 py-2 text-xs font-bold text-[#18181B] disabled:opacity-60"
                  >
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {t?.[`reportsStatus${status === 'new' ? 'New' : status === 'in_progress' ? 'InProgress' : 'Resolved'}`] || status}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-bold text-[#6B7280]">{t?.reportsReporter || 'Reportó'}</dt>
                  <dd className="break-all text-[#18181B]">{item.reporterName || item.reporterId || '—'}</dd>
                </div>
                <div>
                  <dt className="font-bold text-[#6B7280]">{t?.reportsTarget || 'Usuario reportado'}</dt>
                  <dd className="break-all text-[#18181B]">{item.targetUserName || item.targetUserId || '—'}</dd>
                </div>
              </dl>
              {item.note && (
                <div>
                  <h3 className="text-xs font-bold text-[#6B7280]">{t?.reportsNote || 'Detalle'}</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#18181B]">
                    {item.note}
                  </p>
                </div>
              )}
              {updatingId === item.id && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t?.saving || 'Guardando...'}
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
            {isLoadingMore ? t?.loading || 'Cargando...' : t?.loadMore || 'Cargar más'}
          </button>
        </div>
      )}
    </section>
  );
}
