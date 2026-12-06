import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  or,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onIdTokenChanged } from 'firebase/auth';
import { db, auth } from './firebase/config';
import {
  deleteStorageImagesIfUnreferenced,
  uploadImageFile,
} from './utils/storageHelpers';
import { translations } from './translations';

import { BADGES_CATALOG } from './data/badgesCatalog';

import { useTradeLifecycle } from './hooks/useTradeLifecycle';
import { useAuthAndOnboarding } from './hooks/useAuthAndOnboarding';
import { useModeration } from './hooks/useModeration';
import { evaluateUserBadges } from './utils/badgeHelpers';
import { deleteAccountAndData } from './utils/accountHelpers';
import { isFirestoreDocId, mapFirestoreDocument } from './utils/firestoreIdHelpers';
import {
  fromPublicLocationBuckets,
  toPublicLocationBuckets,
  toPublicProfile,
} from './utils/profileHelpers';
import { CURRENT_TERMS_VERSION } from './utils/legalVersion';

import Navbar from './components/Navbar';
import NavbarInferior from './components/NavbarInferior';
import WelcomeBanner from './components/WelcomeBanner';
import AnalyticsConsentBanner from './components/AnalyticsConsentBanner';
import {
  EmailVerificationGate,
  TermsAcceptanceGate,
} from './components/auth/AccountAccessGates';

const AuthView = lazy(() => import('./views/AuthView'));
const MainViews = lazy(() => import('./components/MainViews'));
const TradeModal = lazy(() => import('./components/TradeModal'));
const OnboardingModal = lazy(() => import('./components/OnboardingModal'));

const PUZZLE_PAGE_SIZE = 24;
const PROFILE_QUERY_CHUNK_SIZE = 30;

function getPuzzleImageUrls(puzzle) {
  const images = Array.isArray(puzzle?.images) ? puzzle.images : [];
  return Array.from(
    new Set(
      [...images, puzzle?.image]
        .filter((image) => typeof image === 'string' && image.trim())
    )
  );
}

function mapPuzzleDocument(docSnap) {
  const data = docSnap.data();
  return {
    id: docSnap.id,
    ...data,
    ...fromPublicLocationBuckets(data),
  };
}

function hasTradeHistoryForPuzzle(puzzleId, trades, proposals) {
  return [...trades, ...proposals].some(
    (record) =>
      record.requestedPuzzleId === puzzleId ||
      record.offeredPuzzleId === puzzleId ||
      record.requestedPuzzle?.id === puzzleId ||
      record.offeredPuzzle?.id === puzzleId
  );
}

export default function App() {
  const [lang, setLang] = useState('es');
  const t = translations[lang] || translations.es;

  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState('explore');
  const [previousTab, setPreviousTab] = useState('explore');
  const [viewedUserId, setViewedUserId] = useState(null);

  const [puzzles, setPuzzles] = useState([]);
  const [completedPuzzles, setCompletedPuzzles] = useState([]);
  const [completedPuzzlePageState, setCompletedPuzzlePageState] = useState({});
  const [userBadges, setUserBadges] = useState({});
  const [favorites, setFavorites] = useState({});
  const [tradeModalPuzzle, setTradeModalPuzzle] = useState(null);
  const [trades, setTrades] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [inboxNavigationVersion, setInboxNavigationVersion] = useState(0);
  const [profileNavigationVersion, setProfileNavigationVersion] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasMorePuzzles, setHasMorePuzzles] = useState(false);
  const [isLoadingMorePuzzles, setIsLoadingMorePuzzles] = useState(false);
  const [puzzleLoadMoreError, setPuzzleLoadMoreError] = useState('');
  const puzzleCursorRef = useRef(null);
  const hasLoadedOlderPuzzlesRef = useRef(false);
  const loadingMorePuzzlesRef = useRef(false);
  const completedPuzzleCursorsRef = useRef(new Map());
  const completedPuzzleOlderItemsRef = useRef(new Map());
  const completedPuzzleLoadedOlderRef = useRef(new Set());
  const completedPuzzleLoadingRef = useRef(new Set());
  const loadedProfileIdsRef = useRef(new Set());

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      setAuthReady(true);
      if (!firebaseUser) {
        setIsAdmin(false);
        return;
      }

      try {
        const tokenResult = await firebaseUser.getIdTokenResult();
        setIsAdmin(tokenResult.claims.admin === true);
      } catch (error) {
        console.error('Error comprobando permisos de administrador:', error);
        setIsAdmin(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleNavigateTab = (tabId) => {
    setActiveTab(tabId);
    if (tabId === 'profile') {
      setProfileNavigationVersion((version) => version + 1);
    }
    if (tabId === 'messages') {
      setInboxNavigationVersion((version) => version + 1);
      clearSelectedProposal();
    }
  };

  // Suscripción en tiempo real a rompecabezas en Firestore (público en Explorar)
  useEffect(() => {
    const puzzlesQuery = query(
      collection(db, 'puzzles'),
      orderBy('createdAt', 'desc'),
      limit(PUZZLE_PAGE_SIZE)
    );

    const unsubscribe = onSnapshot(
      puzzlesQuery,
      (snapshot) => {
        const pageDocs = snapshot.docs;
        const firestorePuzzles = snapshot.docs.map(mapPuzzleDocument);

        if (!hasLoadedOlderPuzzlesRef.current) {
          puzzleCursorRef.current = pageDocs[pageDocs.length - 1] || null;
          setHasMorePuzzles(pageDocs.length === PUZZLE_PAGE_SIZE);
        }
        setPuzzles((previous) => {
          const firstPageIds = new Set(firestorePuzzles.map((puzzle) => puzzle.id));
          const olderPuzzles = previous.filter(
            (puzzle) => !firstPageIds.has(puzzle.id)
          );
          return [...firestorePuzzles, ...olderPuzzles];
        });
      },
      (error) => {
        console.error('Error escuchando colección puzzles:', error);
      }
    );

    return () => unsubscribe();
  }, []);

  const loadMorePuzzles = async () => {
    if (
      !hasMorePuzzles ||
      !puzzleCursorRef.current ||
      loadingMorePuzzlesRef.current
    ) {
      return;
    }

    loadingMorePuzzlesRef.current = true;
    setIsLoadingMorePuzzles(true);
    setPuzzleLoadMoreError('');
    try {
      const nextPage = await getDocs(
        query(
          collection(db, 'puzzles'),
          orderBy('createdAt', 'desc'),
          startAfter(puzzleCursorRef.current),
          limit(PUZZLE_PAGE_SIZE)
        )
      );
      if (nextPage.docs.length > 0) {
        hasLoadedOlderPuzzlesRef.current = true;
        puzzleCursorRef.current = nextPage.docs[nextPage.docs.length - 1];
        const nextPuzzles = nextPage.docs.map(mapPuzzleDocument);
        setPuzzles((previous) => {
          const existingIds = new Set(previous.map((puzzle) => puzzle.id));
          return [
            ...previous,
            ...nextPuzzles.filter((puzzle) => !existingIds.has(puzzle.id)),
          ];
        });
      }
      setHasMorePuzzles(nextPage.docs.length === PUZZLE_PAGE_SIZE);
    } catch (error) {
      console.error('Error cargando más rompecabezas:', error);
      setPuzzleLoadMoreError(
        t?.loadMorePuzzlesError ||
          'No se pudieron cargar más rompecabezas. Intentá nuevamente.'
      );
    } finally {
      loadingMorePuzzlesRef.current = false;
      setIsLoadingMorePuzzles(false);
    }
  };

  // Hidrata favoritos desde el perfil de Firestore del usuario autenticado
  useEffect(() => {
    if (!currentUser?.id) return;
    if (!Array.isArray(currentUser.favorites)) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFavorites((prev) => ({
      ...prev,
      [currentUser.id]: currentUser.favorites,
    }));
  }, [currentUser?.id, currentUser?.favorites]);

  const {
    blockedUserIds,
    reports,
    blockUser,
    unblockUser,
    reportUser,
  } = useModeration({
    currentUser,
    trades,
    setTrades,
    proposals,
    setProposals,
    t,
  });

  const {
    selectedProposalId,
    pendingTradesCount,
    clearSelectedProposal,
    resetTradesSessionState,
    createTradeProposal,
    acceptTrade,
    rejectTrade,
    cancelTrade,
    openChatFromTrade,
    completeTrade,
  } = useTradeLifecycle({
    currentUser,
    users,
    puzzles,
    setPuzzles,
    setFavorites,
    setActiveTab,
    trades,
    setTrades,
    proposals,
    setProposals,
    blockedUserIds,
    t,
  });

  const {
    isLoggedIn,
    setIsLoggedIn,
    authModalMode,
    authPromptReason,
    showOnboarding,
    onboardingStep,
    setOnboardingStep,
    onboardingSteps,
    openAuthModal,
    closeAuthModal,
    finishOnboarding,
    handleAuthSuccess,
    handleLogout,
    handleRegisterUser,
    handleTabChange,
    handleRequestTrade,
    handleOpenUserProfile: openUserProfileFromAuth,
    toggleFavoriteWithAuth,
  } = useAuthAndOnboarding({
    currentUser,
    setCurrentUser,
    setUsers,
    setUserBadges,
    setFavorites,
    activeTab,
    setActiveTab,
    setPreviousTab,
    setViewedUserId,
    setTradeModalPuzzle,
    onNavigateTab: handleNavigateTab,
    onResetTradesSession: resetTradesSessionState,
    t,
  });

  const handleOpenUserProfile = (userId) => {
    openUserProfileFromAuth(userId);
    if (!userId || users.some((user) => user.id === userId)) return;

    getDoc(doc(db, 'publicProfiles', userId))
      .then((profileSnapshot) => {
        if (!profileSnapshot.exists()) return;
        const profile = { id: profileSnapshot.id, ...profileSnapshot.data() };
        setUsers((previous) =>
          previous.some((user) => user.id === profile.id)
            ? previous
            : [...previous, profile]
        );
      })
      .catch((error) => {
        console.error('Error cargando perfil público:', error);
      });
  };

  const canListenPrivateCollections =
    authReady &&
    Boolean(auth.currentUser?.emailVerified) &&
    currentUser?.acceptedTermsVersion === CURRENT_TERMS_VERSION &&
    (isLoggedIn || Boolean(currentUser?.id));

  const puzzleOwnerIdsKey = Array.from(
    new Set(puzzles.map((puzzle) => puzzle.userId).filter(Boolean))
  )
    .sort()
    .join(',');

  // Load public profiles only for owners of puzzles that have been loaded.
  useEffect(() => {
    if (!authReady) return undefined;

    const ownerIds = puzzleOwnerIdsKey
      .split(',')
      .filter((userId) => userId && !loadedProfileIdsRef.current.has(userId));
    let cancelled = false;

    if (ownerIds.length === 0) return undefined;

    const loadPublicProfiles = async () => {
      try {
        const profilePages = await Promise.all(
          Array.from(
            { length: Math.ceil(ownerIds.length / PROFILE_QUERY_CHUNK_SIZE) },
            (_, index) =>
              getDocs(
                query(
                  collection(db, 'publicProfiles'),
                  where(
                    documentId(),
                    'in',
                    ownerIds.slice(
                      index * PROFILE_QUERY_CHUNK_SIZE,
                      (index + 1) * PROFILE_QUERY_CHUNK_SIZE
                    )
                  )
                )
              )
          )
        );
        if (cancelled) return;
        ownerIds.forEach((userId) => loadedProfileIdsRef.current.add(userId));
        const profiles = profilePages.flatMap((page) =>
          page.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
        );
        setUsers((previous) => {
          const profileIds = new Set(profiles.map((profile) => profile.id));
          return [
            ...previous.filter((profile) => !profileIds.has(profile.id)),
            ...profiles,
          ];
        });
      } catch (error) {
        console.error('Error cargando perfiles de propietarios:', error);
      }
    };

    loadPublicProfiles();
    return () => {
      cancelled = true;
    };
  }, [authReady, puzzleOwnerIdsKey]);

  useEffect(() => {
    if (!canListenPrivateCollections || !currentUser?.id) return;

    const unsubscribe = onSnapshot(
      doc(db, 'users', currentUser.id),
      (snapshot) => {
        if (!snapshot.exists()) return;
        setCurrentUser((prev) =>
          prev?.id === snapshot.id
            ? { ...prev, ...snapshot.data() }
            : prev
        );
      },
      (error) => {
        console.error('Error escuchando el perfil privado:', error);
      }
    );

    return () => unsubscribe();
  }, [canListenPrivateCollections, currentUser?.id]);

  // Suscripción en tiempo real a armados completados en Firestore (solo con sesión activa)
  useEffect(() => {
    if (!canListenPrivateCollections) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCompletedPuzzles([]);
      return;
    }

    const profileOwnerIds = Array.from(
      new Set([
        currentUser?.id,
        activeTab === 'userProfile' ? viewedUserId : null,
      ].filter(Boolean))
    );
    if (profileOwnerIds.length === 0) return undefined;

    const snapshotsByOwner = new Map();
    const unsubscribers = profileOwnerIds.map((ownerId) =>
      onSnapshot(
        query(
          collection(db, 'completedPuzzles'),
          where('userId', '==', ownerId),
          orderBy('createdAt', 'desc'),
          limit(50)
        ),
        (snapshot) => {
          const latestItems = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }));
          const olderItems =
            completedPuzzleOlderItemsRef.current.get(ownerId) || [];
          const latestIds = new Set(latestItems.map((item) => item.id));
          snapshotsByOwner.set(ownerId, [
            ...latestItems,
            ...olderItems.filter((item) => !latestIds.has(item.id)),
          ]);
          if (!completedPuzzleLoadedOlderRef.current.has(ownerId)) {
            completedPuzzleCursorsRef.current.set(
              ownerId,
              snapshot.docs[snapshot.docs.length - 1] || null
            );
            setCompletedPuzzlePageState((previous) => ({
              ...previous,
              [ownerId]: {
                hasMore: snapshot.docs.length === 50,
                isLoading: false,
              },
            }));
          }
          setCompletedPuzzles(
            Array.from(snapshotsByOwner.values()).flat()
          );
        },
        (error) => {
          console.error('Error escuchando armados del perfil:', error);
        }
      )
    );

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [
    canListenPrivateCollections,
    currentUser?.id,
    activeTab,
    viewedUserId,
  ]);

  const loadMoreCompletedPuzzles = async (ownerId) => {
    const cursor = completedPuzzleCursorsRef.current.get(ownerId);
    const pageState = completedPuzzlePageState[ownerId];
    if (
      !ownerId ||
      !cursor ||
      !pageState?.hasMore ||
      completedPuzzleLoadingRef.current.has(ownerId)
    ) {
      return;
    }

    completedPuzzleLoadingRef.current.add(ownerId);
    setCompletedPuzzlePageState((previous) => ({
      ...previous,
      [ownerId]: { ...previous[ownerId], isLoading: true },
    }));

    try {
      const nextPage = await getDocs(
        query(
          collection(db, 'completedPuzzles'),
          where('userId', '==', ownerId),
          orderBy('createdAt', 'desc'),
          startAfter(cursor),
          limit(50)
        )
      );
      const pageItems = nextPage.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      if (nextPage.docs.length > 0) {
        completedPuzzleLoadedOlderRef.current.add(ownerId);
        completedPuzzleCursorsRef.current.set(
          ownerId,
          nextPage.docs[nextPage.docs.length - 1]
        );
        const olderItems = [
          ...(completedPuzzleOlderItemsRef.current.get(ownerId) || []),
          ...pageItems,
        ];
        completedPuzzleOlderItemsRef.current.set(ownerId, olderItems);
        setCompletedPuzzles((previous) => {
          const existingIds = new Set(
            previous
              .filter((item) => item.userId === ownerId)
              .map((item) => item.id)
          );
          return [
            ...previous,
            ...pageItems.filter((item) => !existingIds.has(item.id)),
          ];
        });
      }
      setCompletedPuzzlePageState((previous) => ({
        ...previous,
        [ownerId]: {
          hasMore: nextPage.docs.length === 50,
          isLoading: false,
        },
      }));
    } catch (error) {
      console.error('Error cargando más armados del perfil:', error);
      setCompletedPuzzlePageState((previous) => ({
        ...previous,
        [ownerId]: {
          ...previous[ownerId],
          isLoading: false,
        },
      }));
      throw error;
    } finally {
      completedPuzzleLoadingRef.current.delete(ownerId);
    }
  };

  // Suscripción en tiempo real a intercambios en Firestore (solo con sesión activa)
  useEffect(() => {
    if (!canListenPrivateCollections) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTrades([]);
      return;
    }

    const tradesQuery = query(
      collection(db, 'trades'),
      or(
        where('senderId', '==', auth.currentUser.uid),
        where('receiverId', '==', auth.currentUser.uid)
      )
    );

    const unsubscribe = onSnapshot(
      tradesQuery,
      (snapshot) => {
        const firestoreTrades = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));

        setTrades(
          firestoreTrades.sort(
            (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
          )
        );
      },
      (error) => {
        console.error('Error escuchando colección trades:', error);
      }
    );

    return () => unsubscribe();
  }, [canListenPrivateCollections]);

  // Suscripción en tiempo real a propuestas / chats aceptados en Firestore (solo con sesión activa)
  useEffect(() => {
    if (!canListenPrivateCollections) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProposals([]);
      return;
    }

    const proposalsQuery = query(
      collection(db, 'proposals'),
      or(
        where('senderId', '==', auth.currentUser.uid),
        where('receiverId', '==', auth.currentUser.uid)
      )
    );

    const unsubscribe = onSnapshot(
      proposalsQuery,
      (snapshot) => {
        const firestoreProposals = snapshot.docs.map((docSnap) => ({
          ...mapFirestoreDocument(docSnap),
        }));

        setProposals(
          firestoreProposals.sort(
            (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
          )
        );
      },
      (error) => {
        console.error('Error escuchando colección proposals:', error);
      }
    );

    return () => unsubscribe();
  }, [canListenPrivateCollections]);

  // Keep earned badges permanently, even if a qualifying record is later removed.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUserBadges((prevBadges) => {
      let changed = false;
      const nextBadges = { ...prevBadges };
      const candidateIds = new Set([
        ...Object.keys(prevBadges || {}),
        ...users.map((user) => user.id),
        ...(currentUser?.id ? [currentUser.id] : []),
      ]);

      candidateIds.forEach((userId) => {
        const user =
          (currentUser?.id === userId ? currentUser : null) ||
          users.find((item) => item.id === userId) ||
          null;
        const currentList = Array.isArray(prevBadges?.[userId])
          ? prevBadges[userId]
          : [];
        const evaluatedList = evaluateUserBadges({
          user,
          userId,
          existingBadges: currentList,
          completedPuzzles,
          trades,
          proposals,
        });
        const sameItems =
          currentList.length === evaluatedList.length &&
          currentList.every((badgeId) => evaluatedList.includes(badgeId));

        if (!sameItems) {
          nextBadges[userId] = evaluatedList;
          changed = true;
        }
      });

      return changed ? nextBadges : prevBadges;
    });
  }, [completedPuzzles, trades, proposals, users, currentUser]);

  const isAuthModalOpen = !isLoggedIn && Boolean(authModalMode);

  useEffect(() => {
    if (!isAuthModalOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeAuthModal?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAuthModalOpen, closeAuthModal]);

  const activeTradePuzzle =
    isLoggedIn && tradeModalPuzzle
      ? puzzles.find((puzzle) => puzzle.id === tradeModalPuzzle.id) || null
      : null;

  const handleUpdateProfile = async (updatedData) => {
    if (!currentUser?.id) return;

    const nextUser = { ...currentUser, ...updatedData };
    const previousAvatar = currentUser.avatar;
    const locationChanged =
      nextUser.city !== currentUser.city ||
      nextUser.cp !== currentUser.cp ||
      nextUser.lat !== currentUser.lat ||
      nextUser.lon !== currentUser.lon;

    setCurrentUser(nextUser);
    setUsers((prev) =>
      prev.map((user) =>
        user.id === nextUser.id
          ? { ...user, id: nextUser.id, ...toPublicProfile(nextUser) }
          : user
      )
    );

    try {
      await updateDoc(doc(db, 'users', nextUser.id), updatedData);
      await setDoc(
        doc(db, 'publicProfiles', nextUser.id),
        {
          ...toPublicProfile(nextUser),
          cp: deleteField(),
          lat: deleteField(),
          lon: deleteField(),
        },
        { merge: true }
      );
    } catch (error) {
      console.error('Error actualizando perfil en Firestore:', error);
      setCurrentUser(currentUser);
      setUsers((prev) =>
        prev.map((user) =>
          user.id === currentUser.id
            ? { ...user, id: currentUser.id, ...toPublicProfile(currentUser) }
            : user
        )
      );
      throw error;
    }

    if (previousAvatar && previousAvatar !== nextUser.avatar) {
      try {
        await deleteStorageImagesIfUnreferenced(nextUser.id, [previousAvatar]);
      } catch (error) {
        console.error('Error limpiando la foto anterior del perfil:', error);
      }
    }

    if (!locationChanged) return;

    const publicLocation = toPublicLocationBuckets(nextUser.lat, nextUser.lon);
    const hasValidLocation =
      Number.isInteger(publicLocation.latBucket) &&
      Number.isInteger(publicLocation.lonBucket);
    const publicLat = hasValidLocation
      ? publicLocation.latBucket / 100
      : null;
    const publicLon = hasValidLocation
      ? publicLocation.lonBucket / 100
      : null;

    const ownedPuzzles = puzzles.filter((p) => p.userId === nextUser.id);

    setPuzzles((prevPuzzles) =>
      prevPuzzles.map((puzzle) => {
        if (puzzle.userId !== nextUser.id) return puzzle;
        const publicPuzzle = { ...puzzle };
        delete publicPuzzle.cp;
        const updatedPuzzle = {
          ...publicPuzzle,
          city: nextUser.city,
          distanceKm: 0,
        };
        if (hasValidLocation) {
          updatedPuzzle.lat = publicLat;
          updatedPuzzle.lon = publicLon;
        } else {
          delete updatedPuzzle.lat;
          delete updatedPuzzle.lon;
        }
        return updatedPuzzle;
      })
    );

    // Sincroniza ubicación en los rompecabezas propios guardados en Firestore
    await Promise.all(
      ownedPuzzles.map(async (puzzle) => {
        if (!isFirestoreDocId(puzzle.id)) return;
        try {
          await updateDoc(doc(db, 'puzzles', puzzle.id), {
            city: nextUser.city,
            cp: deleteField(),
            latBucket: hasValidLocation
              ? publicLocation.latBucket
              : deleteField(),
            lonBucket: hasValidLocation
              ? publicLocation.lonBucket
              : deleteField(),
            lat: deleteField(),
            lon: deleteField(),
            distanceKm: 0,
          });
        } catch (error) {
          console.error('Error actualizando ubicación de puzzle en Firestore:', error);
        }
      })
    );
  };

  const toggleFavorite = (puzzleId) => {
    toggleFavoriteWithAuth(puzzleId, async (id) => {
      if (!currentUser?.id) return;

      const currentFavs = Array.isArray(favorites?.[currentUser.id])
        ? favorites[currentUser.id]
        : [];
      const isAlreadyFav = currentFavs.includes(id);
      const nextFavs = isAlreadyFav
        ? currentFavs.filter((favId) => favId !== id)
        : [...currentFavs, id];

      setFavorites((prev) => ({
        ...prev,
        [currentUser.id]: nextFavs,
      }));

      try {
        await updateDoc(doc(db, 'users', currentUser.id), {
          favorites: isAlreadyFav ? arrayRemove(id) : arrayUnion(id),
        });
      } catch (error) {
        console.error('Error guardando favorito en Firestore:', error);
      }
    });
  };

  const addPuzzle = (newPuzzle) => {
    setPuzzles((prev) => {
      if (prev.some((p) => p.id === newPuzzle.id)) return prev;
      return [newPuzzle, ...prev];
    });
    setActiveTab('explore');
  };

  const handleDeletePuzzle = async (puzzleId) => {
    const puzzleToDelete = puzzles.find((puzzle) => puzzle.id === puzzleId);
    const previousPuzzles = puzzles;
    const previousFavorites = favorites;
    setPuzzles((prev) => prev.filter((p) => p.id !== puzzleId));
    setFavorites((prev) => {
      if (Array.isArray(prev)) {
        return prev.filter((id) => id !== puzzleId);
      }
      const next = {};
      Object.entries(prev || {}).forEach(([userId, favIds]) => {
        next[userId] = Array.isArray(favIds)
          ? favIds.filter((id) => id !== puzzleId)
          : [];
      });
      return next;
    });

    if (!isFirestoreDocId(puzzleId)) return;

    try {
      await deleteDoc(doc(db, 'puzzles', puzzleId));
      const puzzleHasTradeHistory = hasTradeHistoryForPuzzle(
        puzzleId,
        trades,
        proposals
      );
      if (!puzzleHasTradeHistory) {
        try {
          await deleteStorageImagesIfUnreferenced(
            currentUser?.id,
            getPuzzleImageUrls(puzzleToDelete)
          );
        } catch (error) {
          console.error('Error limpiando fotos del rompecabezas:', error);
        }
      }
    } catch (error) {
      console.error('Error eliminando rompecabezas en Firestore:', error);
      setPuzzles(previousPuzzles);
      setFavorites(previousFavorites);
    }
  };

  const handleUpdatePuzzle = async (updatedPuzzle) => {
    const previousPuzzle = puzzles.find(
      (puzzle) => puzzle.id === updatedPuzzle.id
    );
    const publicPuzzle = { ...updatedPuzzle };
    delete publicPuzzle.cp;
    const locationBuckets = toPublicLocationBuckets(
      publicPuzzle.lat,
      publicPuzzle.lon
    );
    const hasPublicLocation =
      Number.isInteger(locationBuckets.latBucket) &&
      Number.isInteger(locationBuckets.lonBucket);
    const cleanedPuzzle = { ...publicPuzzle };
    if (hasPublicLocation) {
      cleanedPuzzle.lat = locationBuckets.latBucket / 100;
      cleanedPuzzle.lon = locationBuckets.lonBucket / 100;
    } else {
      delete cleanedPuzzle.lat;
      delete cleanedPuzzle.lon;
    }
    setPuzzles((prev) =>
      prev.map((p) => (p.id === cleanedPuzzle.id ? cleanedPuzzle : p))
    );

    try {
      const { id, ...fieldsToUpdate } = cleanedPuzzle;
      delete fieldsToUpdate.createdAt;
      delete fieldsToUpdate.lat;
      delete fieldsToUpdate.lon;
      delete fieldsToUpdate.latBucket;
      delete fieldsToUpdate.lonBucket;
      await updateDoc(doc(db, 'puzzles', id), {
        ...fieldsToUpdate,
        latBucket: locationBuckets.latBucket ?? deleteField(),
        lonBucket: locationBuckets.lonBucket ?? deleteField(),
        lat: deleteField(),
        lon: deleteField(),
        cp: deleteField(),
      });
      const previousImages = getPuzzleImageUrls(previousPuzzle);
      const updatedImages = new Set(getPuzzleImageUrls(cleanedPuzzle));
      const removedImages = previousImages.filter(
        (image) => !updatedImages.has(image)
      );
      if (
        removedImages.length > 0 &&
        !hasTradeHistoryForPuzzle(id, trades, proposals)
      ) {
        try {
          await deleteStorageImagesIfUnreferenced(currentUser?.id, removedImages);
        } catch (error) {
          console.error('Error limpiando fotos reemplazadas:', error);
        }
      }
    } catch (error) {
      console.error('Error actualizando rompecabezas en Firestore:', error);
      setPuzzles((previous) =>
        previous.map((puzzle) =>
          puzzle.id === previousPuzzle?.id ? previousPuzzle : puzzle
        )
      );
      const oldImageUrls = new Set(getPuzzleImageUrls(previousPuzzle));
      const unusedUploads = getPuzzleImageUrls(cleanedPuzzle).filter(
        (image) => !oldImageUrls.has(image)
      );
      try {
        await deleteStorageImagesIfUnreferenced(currentUser?.id, unusedUploads);
      } catch (cleanupError) {
        console.error('Error limpiando fotos no guardadas:', cleanupError);
      }
      throw error;
    }
  };

  const handleAddCompletedPuzzle = async (newItem) => {
    const ownerId = auth.currentUser?.uid || newItem?.userId || newItem?.ownerId || currentUser?.id || null;
    const image = newItem?.imageFile
      ? await uploadImageFile(newItem.imageFile, 'completedPuzzles')
      : newItem?.image || newItem?.images?.[0] || '';
    const payload = {
      userId: ownerId,
      title: newItem?.title?.trim() || '',
      pieces: Number(newItem?.pieces) || 1000,
      image,
      completedAt: newItem?.completedAt || new Date().toISOString().slice(0, 7),
      note: newItem?.note?.trim() || '',
      createdAt: serverTimestamp(),
    };

    try {
      const docRef = await addDoc(collection(db, 'completedPuzzles'), payload);
      const normalizedItem = {
        id: docRef.id,
        ...payload,
        createdAt: new Date().toISOString(),
      };

      setCompletedPuzzles((prev) => {
        if (prev.some((item) => item.id === normalizedItem.id)) return prev;
        return [normalizedItem, ...prev];
      });

      return normalizedItem;
    } catch (error) {
      console.error('Error guardando armado en Firestore:', error);
      throw error;
    }
  };

  const handleDeleteCompletedPuzzle = async (completedId) => {
    const deletedItem = completedPuzzles.find((item) => item.id === completedId);
    const previousOlderItems = deletedItem
      ? completedPuzzleOlderItemsRef.current.get(deletedItem.userId)
      : undefined;
    if (deletedItem && previousOlderItems) {
      completedPuzzleOlderItemsRef.current.set(
        deletedItem.userId,
        previousOlderItems.filter((item) => item.id !== completedId)
      );
    }
    setCompletedPuzzles((prev) => prev.filter((item) => item.id !== completedId));
    if (!completedId || String(completedId).startsWith('cp')) return;

    try {
      await deleteDoc(doc(db, 'completedPuzzles', completedId));
      try {
        await deleteStorageImagesIfUnreferenced(
          currentUser?.id,
          deletedItem?.image ? [deletedItem.image] : []
        );
      } catch (error) {
        console.error('Error limpiando la foto del armado:', error);
      }
    } catch (error) {
      console.error('Error eliminando armado en Firestore:', error);
      if (deletedItem && previousOlderItems) {
        completedPuzzleOlderItemsRef.current.set(
          deletedItem.userId,
          previousOlderItems
        );
      }
      setCompletedPuzzles((previous) =>
        previous.some((item) => item.id === deletedItem?.id) || !deletedItem
          ? previous
          : [deletedItem, ...previous]
      );
      throw error;
    }
  };

  const handleSendFeedback = async ({ type, message }) => {
    const userId = auth.currentUser?.uid;
    const normalizedMessage =
      typeof message === 'string' ? message.trim() : '';

    if (
      !userId ||
      !['suggestion', 'question', 'bug'].includes(type) ||
      normalizedMessage.length < 10 ||
      normalizedMessage.length > 4000
    ) {
      throw new Error('El mensaje de sugerencias no es válido.');
    }

    try {
      await addDoc(collection(db, 'feedback'), {
        userId,
        type,
        message: normalizedMessage,
        status: 'new',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error guardando mensaje de sugerencias en Firestore:', error);
      throw error;
    }
  };

  const handleCreateTradeProposal = async (newProp) => {
    const targetPuzzle = activeTradePuzzle || tradeModalPuzzle;
    await createTradeProposal(newProp, targetPuzzle);
    setTradeModalPuzzle(null);
  };

  const handleDeleteAccount = async (password) => {
    if (!currentUser?.id) return;

    try {
      await deleteAccountAndData({
        userId: currentUser.id,
        password,
        setUsers,
        setPuzzles,
        setCompletedPuzzles,
        setUserBadges,
        setFavorites,
        setTrades,
        setProposals,
        resetTradesSessionState,
        setTradeModalPuzzle,
        setViewedUserId,
        setCurrentUser,
        setIsLoggedIn,
        setActiveTab,
        setPreviousTab,
      });
    } catch (error) {
      console.error('Error eliminando cuenta:', error);
      throw error;
    }
  };

  const handleEmailVerified = async (firebaseUser) => {
    const userSnapshot = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (!userSnapshot.exists()) {
      throw new Error(
        t?.verificationProfileMissing ||
          'El perfil no está completo. Cerrá sesión y volvé a intentar el registro.'
      );
    }

    const profileData = {
      id: firebaseUser.uid,
      ...userSnapshot.data(),
      emailVerified: true,
    };
    if (profileData.acceptedTermsVersion === CURRENT_TERMS_VERSION) {
      await setDoc(
        doc(db, 'publicProfiles', firebaseUser.uid),
        {
          ...toPublicProfile(profileData),
          cp: deleteField(),
          lat: deleteField(),
          lon: deleteField(),
        },
        { merge: true }
      );
    }
    setCurrentUser(profileData);
    handleRegisterUser(profileData);
  };

  const handleTermsAccepted = (updatedUser) => {
    setCurrentUser({ ...updatedUser, emailVerified: true });
    handleRegisterUser(updatedUser);
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#18181B] flex flex-col font-sans pb-[calc(5rem+env(safe-area-inset-bottom))] transition-colors duration-300">
      <Navbar
        currentUser={currentUser}
        isLoggedIn={isLoggedIn}
        isAdmin={isAdmin}
        onOpenAuthModal={openAuthModal}
        setActiveTab={handleTabChange}
        lang={lang}
        setLang={setLang}
        tradesCount={pendingTradesCount}
        activeTab={activeTab}
        t={t}
      />

      {!isLoggedIn && activeTab === 'explore' && (
        <WelcomeBanner onOpenAuthModal={openAuthModal} t={t} />
      )}

      <Suspense fallback={null}>
        <MainViews
        activeTab={activeTab}
        previousTab={previousTab}
        viewedUserId={viewedUserId}
        currentUser={currentUser}
        users={users}
        puzzles={puzzles}
        trades={trades}
        completedPuzzles={completedPuzzles}
        badgesCatalog={BADGES_CATALOG}
        userBadges={userBadges}
        favorites={favorites}
        proposals={proposals}
        setProposals={setProposals}
        inboxNavigationVersion={inboxNavigationVersion}
        profileNavigationVersion={profileNavigationVersion}
        selectedProposalId={selectedProposalId}
        onClearSelectedProposal={clearSelectedProposal}
        setTradeModalPuzzle={handleRequestTrade}
        setIsLoggedIn={setIsLoggedIn}
        onLogout={handleLogout}
        onTabChange={handleTabChange}
        onOpenUserProfile={handleOpenUserProfile}
        onUpdateProfile={handleUpdateProfile}
        onToggleFavorite={toggleFavorite}
        onAddPuzzle={addPuzzle}
        onDeletePuzzle={handleDeletePuzzle}
        onUpdatePuzzle={handleUpdatePuzzle}
        onAddCompletedPuzzle={handleAddCompletedPuzzle}
        onDeleteCompletedPuzzle={handleDeleteCompletedPuzzle}
        onAcceptTrade={acceptTrade}
        onRejectTrade={rejectTrade}
        onCancelTrade={cancelTrade}
        onConfirmTrade={completeTrade}
        onOpenChat={openChatFromTrade}
        lang={lang}
        t={t}
        blockedUserIds={blockedUserIds}
        reports={reports}
        onBlockUser={blockUser}
        onUnblockUser={unblockUser}
        onReportUser={reportUser}
        onDeleteAccount={handleDeleteAccount}
        onSendFeedback={handleSendFeedback}
        isAdmin={isAdmin}
        completedPuzzlePageState={
          completedPuzzlePageState[
            activeTab === 'userProfile' ? viewedUserId : currentUser?.id
          ] || { hasMore: false, isLoading: false }
        }
        onLoadMoreCompletedPuzzles={loadMoreCompletedPuzzles}
        onLoadMorePuzzles={loadMorePuzzles}
        hasMorePuzzles={hasMorePuzzles}
        isLoadingMorePuzzles={isLoadingMorePuzzles}
        puzzleLoadMoreError={puzzleLoadMoreError}
      />
      </Suspense>

      {activeTradePuzzle && (
        <Suspense fallback={null}>
          <TradeModal
            puzzle={activeTradePuzzle}
            currentUser={currentUser}
            puzzles={puzzles}
            trades={trades}
            onClose={() => setTradeModalPuzzle(null)}
            onPropose={handleCreateTradeProposal}
            t={t}
          />
        </Suspense>
      )}

      <NavbarInferior
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        proposals={proposals}
        isLoggedIn={isLoggedIn}
        currentUserId={currentUser?.id}
        t={t}
      />

      {isAuthModalOpen && (
        <div
          onClick={closeAuthModal}
          className="fixed inset-0 z-50 bg-[#18181B]/45 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl animate-modal-pop"
          >
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label={t?.closeModal || 'Cerrar'}
              className="absolute top-4 right-4 z-10 bg-[#F5F3FF] hover:bg-[#EBE7FF] text-[#18181B] rounded-full w-8 h-8 flex items-center justify-center text-sm font-bold border border-[#E5E0F5] transition-all duration-200 active:scale-90"
            >
              ✕
            </button>

            <Suspense fallback={null}>
              <AuthView
                key={authModalMode}
                asModal
                initialMode={authModalMode}
                promptReason={authPromptReason}
                users={users}
                onRegisterUser={handleRegisterUser}
                setCurrentUser={setCurrentUser}
                setIsLoggedIn={setIsLoggedIn}
                onAuthSuccess={handleAuthSuccess}
                lang={lang}
                setLang={setLang}
                t={t}
              />
            </Suspense>
          </div>
        </div>
      )}

      {isLoggedIn && showOnboarding && (
        <Suspense fallback={null}>
          <OnboardingModal
            currentUser={currentUser}
            steps={onboardingSteps}
            currentStep={onboardingStep}
            onSelectStep={setOnboardingStep}
            onPrevStep={() => setOnboardingStep((prev) => Math.max(0, prev - 1))}
            onNextStep={() =>
              setOnboardingStep((prev) => Math.min(onboardingSteps.length - 1, prev + 1))
            }
            onFinish={finishOnboarding}
            t={t}
          />
        </Suspense>
      )}

      <AnalyticsConsentBanner t={t} />

      {isLoggedIn && currentUser?.emailVerified !== true && (
        <EmailVerificationGate
          email={currentUser?.email || auth.currentUser?.email || ''}
          onVerified={handleEmailVerified}
          onLogout={handleLogout}
          t={t}
        />
      )}

      {isLoggedIn &&
        currentUser?.emailVerified === true &&
        currentUser?.acceptedTermsVersion !== CURRENT_TERMS_VERSION && (
          <TermsAcceptanceGate
            currentUser={currentUser}
            onAccepted={handleTermsAccepted}
            onLogout={handleLogout}
            t={t}
          />
        )}
    </div>
  );
}