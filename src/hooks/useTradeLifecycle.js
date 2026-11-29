import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  addDoc,
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { buildAcceptedTradeProposal } from '../utils/tradeHelpers';
import { isFirestoreDocId } from '../utils/firestoreIdHelpers';

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

async function deletePuzzleIfOwned(puzzleId, userId) {
  const puzzleRef = doc(db, 'puzzles', puzzleId);
  const snapshot = await getDoc(puzzleRef);
  if (!snapshot.exists()) return true;
  if (snapshot.data().userId !== userId) return false;

  try {
    await deleteDoc(puzzleRef);
    return true;
  } catch (error) {
    const latestSnapshot = await getDoc(puzzleRef);
    if (!latestSnapshot.exists()) return true;
    throw error;
  }
}

export function useTradeLifecycle({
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
  blockedUserIds = [],
  t,
}) {
  const [selectedProposalId, setSelectedProposalId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const authenticatedUserId = auth.currentUser?.uid || null;
  const completedPuzzleDeleteAttempts = useRef(new Set());
  const blockedSet = useMemo(
    () => new Set(Array.isArray(blockedUserIds) ? blockedUserIds : []),
    [blockedUserIds]
  );

  const isBlockedPair = useCallback(
    (otherUserId) => {
      if (!otherUserId || !currentUser?.id) return false;
      return otherUserId !== currentUser.id && blockedSet.has(otherUserId);
    },
    [blockedSet, currentUser]
  );

  // Vencimiento automático de propuestas pendientes tras 48 horas
  useEffect(() => {
    const expireOutdatedTrades = () => {
      const currentTs = Date.now();
      setTrades((prev) => {
        let changed = false;
        const next = prev.map((tr) => {
          const isPending = !tr.status || tr.status === 'pending';
          if (!isPending) return tr;

          const expiresAt =
            typeof tr.expiresAt === 'number'
              ? tr.expiresAt
              : typeof tr.createdAt === 'number'
                ? tr.createdAt + FORTY_EIGHT_HOURS_MS
                : null;

          if (expiresAt && currentTs >= expiresAt) {
            changed = true;
            if (isFirestoreDocId(tr.id)) {
              updateDoc(doc(db, 'trades', tr.id), {
                status: 'rejected',
                expired: true,
                rejectedAt: currentTs,
              }).catch((err) =>
                console.error('Error marcando intercambio vencido:', err)
              );
            }
            return {
              ...tr,
              status: 'rejected',
              expired: true,
              rejectedAt: currentTs,
            };
          }
          return tr;
        });
        return changed ? next : prev;
      });
    };

    expireOutdatedTrades();
    const interval = setInterval(() => {
      setNow(Date.now());
      expireOutdatedTrades();
    }, 30000);
    return () => clearInterval(interval);
  }, [setTrades]);

  const pendingTradesCount = currentUser?.id
    ? trades.filter((tr) => {
        const isPending = !tr.status || tr.status === 'pending';
        if (!isPending) return false;

        const expiresAt =
          typeof tr.expiresAt === 'number'
            ? tr.expiresAt
            : typeof tr.createdAt === 'number'
              ? tr.createdAt + FORTY_EIGHT_HOURS_MS
              : null;
        if (expiresAt && now >= expiresAt) return false;

        const senderId = tr.sender?.id || tr.senderId;
        if (senderId === currentUser.id) return false;
        if (isBlockedPair(senderId)) return false;

        const explicitTargetId = tr.targetUserId || tr.receiverId || tr.ownerId;
        if (explicitTargetId) {
          return explicitTargetId === currentUser.id;
        }

        const foundRequested = puzzles.find((p) => p.id === tr.requestedPuzzleId);
        const requested = foundRequested || tr.requestedPuzzle;
        const ownerId =
          requested?.userId ||
          requested?.ownerId ||
          tr.requestedPuzzle?.userId;

        return ownerId === currentUser.id;
      }).length
    : 0;

  useEffect(() => {
    if (!authenticatedUserId || !Array.isArray(proposals)) return;

    proposals.forEach((proposal) => {
      if (
        !isFirestoreDocId(proposal.id) ||
        !['completed', 'confirmed'].includes(proposal.status) ||
        ![proposal.senderId, proposal.receiverId].includes(authenticatedUserId) ||
        !proposal.confirmations?.[proposal.senderId] ||
        !proposal.confirmations?.[proposal.receiverId]
      ) {
        return;
      }

      const tradePuzzleIds = [
        proposal.requestedPuzzleId || proposal.requestedPuzzle?.id,
        proposal.offeredPuzzleId || proposal.offeredPuzzle?.id,
      ];
      const ownedPuzzle = puzzles.find(
        (puzzle) =>
          tradePuzzleIds.includes(puzzle.id) &&
          puzzle.userId === authenticatedUserId
      );
      if (!ownedPuzzle || !isFirestoreDocId(ownedPuzzle.id)) return;

      const attemptKey = `${authenticatedUserId}:${proposal.id}:${ownedPuzzle.id}`;
      if (completedPuzzleDeleteAttempts.current.has(attemptKey)) return;
      completedPuzzleDeleteAttempts.current.add(attemptKey);

      deletePuzzleIfOwned(ownedPuzzle.id, authenticatedUserId)
        .then((deleted) => {
          if (!deleted) {
            completedPuzzleDeleteAttempts.current.delete(attemptKey);
            console.error(
              'No se eliminó el puzzle del intercambio porque no pertenece a la sesión autenticada.'
            );
            return;
          }
          setPuzzles((prev) =>
            prev.filter((puzzle) => puzzle.id !== ownedPuzzle.id)
          );
          setFavorites((prev) => {
            if (Array.isArray(prev)) {
              return prev.filter((id) => id !== ownedPuzzle.id);
            }
            const next = {};
            Object.entries(prev || {}).forEach(([userId, favoriteIds]) => {
              next[userId] = Array.isArray(favoriteIds)
                ? favoriteIds.filter((id) => id !== ownedPuzzle.id)
                : [];
            });
            return next;
          });
          updateDoc(doc(db, 'users', authenticatedUserId), {
            favorites: arrayRemove(ownedPuzzle.id),
          }).catch((error) =>
            console.error('Error actualizando favoritos tras el intercambio:', error)
          );
        })
        .catch((error) => {
          completedPuzzleDeleteAttempts.current.delete(attemptKey);
          console.error('Error eliminando puzzle propio tras el intercambio:', error);
        });
    });
  }, [authenticatedUserId, proposals, puzzles, setFavorites, setPuzzles]);

  const clearSelectedProposal = useCallback(() => {
    setSelectedProposalId(null);
  }, []);

  const resetTradesSessionState = useCallback(() => {
    setSelectedProposalId(null);
  }, []);

  const createTradeProposal = useCallback(
    async (newProp, targetPuzzle) => {
      const targetOwnerId =
        newProp.receiverId ||
        newProp.targetOwnerId ||
        targetPuzzle?.userId ||
        targetPuzzle?.ownerId;

      if (isBlockedPair(targetOwnerId)) return;

      const createdTs = Date.now();
      const expiresAt = createdTs + FORTY_EIGHT_HOURS_MS;

      const tradePayload = {
        senderId: newProp.senderId || currentUser?.id,
        senderName: newProp.senderName || currentUser?.name,
        senderAvatar: newProp.senderAvatar || currentUser?.avatar || '',
        receiverId: targetOwnerId,
        receiverName:
          newProp.receiverName ||
          newProp.targetOwnerName ||
          targetPuzzle?.userName ||
          '',
        requestedPuzzleId:
          newProp.requestedPuzzleId ||
          newProp.puzzleTargetId ||
          targetPuzzle?.id ||
          null,
        requestedPuzzleTitle:
          targetPuzzle?.title || newProp.requestedPuzzle?.title || '',
        offeredPuzzleId: newProp.offeredPuzzleId || newProp.puzzleOfferedId || null,
        offeredPuzzleTitle: newProp.offeredPuzzle?.title || '',
        message: newProp.message || newProp.messages?.[0]?.text || '',
        status: 'pending',
        createdAt: createdTs,
        expiresAt,
        serverCreatedAt: serverTimestamp(),
      };

      const optimisticTrade = {
        id: newProp.id || `tr_${createdTs}`,
        ...tradePayload,
        requestedPuzzle: targetPuzzle || newProp.requestedPuzzle,
        offeredPuzzle: newProp.offeredPuzzle,
      };

      setTrades((prev) => [optimisticTrade, ...prev]);
      setActiveTab('trades');

      try {
        const docRef = await addDoc(collection(db, 'trades'), tradePayload);
        setTrades((prev) =>
          prev.map((tr) =>
            tr.id === optimisticTrade.id ? { ...tr, id: docRef.id } : tr
          )
        );
      } catch (error) {
        console.error('Error guardando propuesta de intercambio en Firestore:', error);
        setTrades((prev) =>
          prev.filter((tr) => tr.id !== optimisticTrade.id)
        );
        setActiveTab('explore');
        throw error;
      }
    },
    [currentUser, isBlockedPair, setActiveTab, setTrades]
  );

  const acceptTrade = useCallback(
    async (tradeId) => {
      const acceptedTrade = trades.find((tr) => tr.id === tradeId);
      if (!acceptedTrade) return;

      const otherUserId =
        (acceptedTrade.sender?.id || acceptedTrade.senderId) === currentUser?.id
          ? acceptedTrade.receiverId || acceptedTrade.targetUserId || acceptedTrade.ownerId
          : acceptedTrade.sender?.id || acceptedTrade.senderId;

      if (isBlockedPair(otherUserId)) return;

      const existingProposal = proposals.find(
        (p) => p.tradeId === tradeId || p.id === acceptedTrade.chatProposalId
      );
      if (existingProposal) {
        const readBy = {
          ...existingProposal.readBy,
          [currentUser.id]: true,
        };
        setProposals((prev) =>
          prev.map((p) => (p.id === existingProposal.id ? { ...p, readBy } : p))
        );
        setTrades((prev) =>
          prev.map((tr) =>
            tr.id === tradeId
              ? { ...tr, status: 'accepted', chatProposalId: existingProposal.id }
              : tr
          )
        );
        setSelectedProposalId(existingProposal.id);
        setActiveTab('messages');

        if (isFirestoreDocId(existingProposal.id)) {
          updateDoc(doc(db, 'proposals', existingProposal.id), {
            [`readBy.${currentUser.id}`]: true,
          }).catch((err) =>
            console.error('Error actualizando lectura de propuesta:', err)
          );
        }
        if (isFirestoreDocId(tradeId)) {
          updateDoc(doc(db, 'trades', tradeId), {
            status: 'accepted',
            chatProposalId: existingProposal.id,
          }).catch((err) =>
            console.error('Error actualizando estado de intercambio:', err)
          );
        }
        return;
      }

      const builtProposal = buildAcceptedTradeProposal(
        acceptedTrade,
        puzzles,
        users,
        currentUser
      );

      const requestedPuzzle =
        puzzles.find((p) => p.id === acceptedTrade.requestedPuzzleId) ||
        acceptedTrade.requestedPuzzle;
      const offeredPuzzle =
        puzzles.find((p) => p.id === acceptedTrade.offeredPuzzleId) ||
        acceptedTrade.offeredPuzzle;

      const senderId =
        builtProposal?.senderId ||
        acceptedTrade.sender?.id ||
        acceptedTrade.senderId ||
        null;

      const senderName =
        builtProposal?.senderName ||
        acceptedTrade.sender?.name ||
        acceptedTrade.senderName ||
        users.find((u) => u.id === senderId)?.name ||
        'Usuario';

      const receiverId =
        builtProposal?.receiverId ||
        builtProposal?.recipientId ||
        builtProposal?.targetOwnerId ||
        acceptedTrade.receiverId ||
        acceptedTrade.targetUserId ||
        acceptedTrade.ownerId ||
        requestedPuzzle?.userId ||
        currentUser?.id ||
        null;

      const receiverName =
        builtProposal?.receiverName ||
        builtProposal?.recipientName ||
        builtProposal?.targetOwnerName ||
        acceptedTrade.receiverName ||
        users.find((u) => u.id === receiverId)?.name ||
        currentUser?.name ||
        'Usuario';

      const requestedPuzzleId =
        builtProposal?.requestedPuzzleId ||
        acceptedTrade.requestedPuzzleId ||
        requestedPuzzle?.id ||
        null;

      const offeredPuzzleId =
        builtProposal?.offeredPuzzleId ||
        acceptedTrade.offeredPuzzleId ||
        offeredPuzzle?.id ||
        null;

      const puzzleTargetTitle =
        builtProposal?.puzzleTargetTitle ||
        requestedPuzzle?.title ||
        acceptedTrade.puzzleTitle ||
        'Rompecabezas';

      const puzzleOfferedTitle =
        builtProposal?.puzzleOfferedTitle ||
        offeredPuzzle?.title ||
        'Rompecabezas ofrecido';

      const tempProposalId = builtProposal?.id || `chat_${tradeId}_${Date.now()}`;

      const proposalFields = { ...(builtProposal || {}) };
      delete proposalFields.id;
      const proposalPayload = {
        ...proposalFields,
        tradeId,
        senderId,
        senderName,
        receiverId,
        receiverName,
        targetOwnerId: receiverId,
        targetOwnerName: receiverName,
        requestedPuzzleId,
        offeredPuzzleId,
        puzzleTargetTitle,
        puzzleOfferedTitle,
        status: 'accepted',
        read: true,
        readBy: { [currentUser.id]: true },
        createdAt: Date.now(),
        serverCreatedAt: serverTimestamp(),
        messages:
          Array.isArray(builtProposal?.messages) && builtProposal.messages.length > 0
            ? builtProposal.messages
            : acceptedTrade.message
              ? [
                  {
                    senderId,
                    sender: senderName,
                    text: acceptedTrade.message,
                    time: t?.justNow || 'Hace un momento',
                    sentAt: Date.now(),
                  },
                ]
              : [],
        confirmations: {
          ...(senderId ? { [senderId]: false } : {}),
          ...(receiverId ? { [receiverId]: false } : {}),
        },
      };

      const optimisticProposal = {
        id: tempProposalId,
        ...proposalPayload,
      };

      setProposals((prev) => [optimisticProposal, ...prev]);
      setTrades((prev) =>
        prev.map((tr) =>
          tr.id === tradeId
            ? { ...tr, status: 'accepted', chatProposalId: tempProposalId }
            : tr
        )
      );
      setSelectedProposalId(tempProposalId);
      setActiveTab('messages');

      try {
        const propDocRef = await addDoc(collection(db, 'proposals'), proposalPayload);
        setProposals((prev) =>
          prev.map((p) => (p.id === tempProposalId ? { ...p, id: propDocRef.id } : p))
        );
        setTrades((prev) =>
          prev.map((tr) =>
            tr.id === tradeId ? { ...tr, chatProposalId: propDocRef.id } : tr
          )
        );
        setSelectedProposalId((prevSelected) =>
          prevSelected === tempProposalId ? propDocRef.id : prevSelected
        );

        if (isFirestoreDocId(tradeId)) {
          await updateDoc(doc(db, 'trades', tradeId), {
            status: 'accepted',
            chatProposalId: propDocRef.id,
          });
        }
      } catch (error) {
        console.error('Error aceptando intercambio en Firestore:', error);
        setProposals((prev) =>
          prev.filter((p) => p.id !== tempProposalId)
        );
        setTrades((prev) =>
          prev.map((tr) =>
            tr.id === tradeId
              ? { ...tr, status: 'pending', chatProposalId: null }
              : tr
          )
        );
        setSelectedProposalId(null);
        setActiveTab('trades');
      }
    },
    [
      trades,
      proposals,
      puzzles,
      users,
      currentUser,
      isBlockedPair,
      setActiveTab,
      setProposals,
      setTrades,
      t,
    ]
  );

  const rejectTrade = useCallback(
    async (tradeId) => {
      const rejectedAt = Date.now();
      setTrades((prev) =>
        prev.map((tr) =>
          tr.id === tradeId ? { ...tr, status: 'rejected', rejectedAt } : tr
        )
      );

      if (!isFirestoreDocId(tradeId)) return;

      try {
        await updateDoc(doc(db, 'trades', tradeId), {
          status: 'rejected',
          rejectedAt,
        });
      } catch (error) {
        console.error('Error rechazando intercambio en Firestore:', error);
      }
    },
    [setTrades]
  );

  const cancelTrade = useCallback(
    async (tradeId) => {
      const trade = trades.find((item) => item.id === tradeId);
      const senderId = trade?.sender?.id || trade?.senderId;
      if (
        !trade ||
        senderId !== currentUser?.id ||
        (trade.status || 'pending') !== 'pending'
      ) {
        return;
      }

      const cancelledAt = Date.now();
      if (isFirestoreDocId(tradeId)) {
        try {
          await updateDoc(doc(db, 'trades', tradeId), {
            status: 'cancelled',
            cancelledAt,
          });
        } catch (error) {
          console.error('Error cancelando propuesta de intercambio en Firestore:', error);
          throw error;
        }
      }

      setTrades((prev) =>
        prev.map((item) =>
          item.id === tradeId
            ? { ...item, status: 'cancelled', cancelledAt }
            : item
        )
      );
    },
    [currentUser?.id, setTrades, trades]
  );

  const openChatFromTrade = useCallback(
    (trade) => {
      const matchedProposal = proposals.find(
        (p) => p.id === trade.chatProposalId || p.tradeId === trade.id
      );
      if (matchedProposal) {
        const readBy = {
          ...matchedProposal.readBy,
          [currentUser?.id]: true,
        };
        setProposals((prev) =>
          prev.map((p) => (p.id === matchedProposal.id ? { ...p, readBy } : p))
        );
        setSelectedProposalId(matchedProposal.id);
        if (isFirestoreDocId(matchedProposal.id)) {
          updateDoc(doc(db, 'proposals', matchedProposal.id), {
            [`readBy.${currentUser?.id}`]: true,
          }).catch((err) => console.error('Error marcando chat como leído:', err));
        }
      }
      setActiveTab('messages');
    },
    [currentUser?.id, proposals, setActiveTab, setProposals]
  );

  const completeTrade = useCallback(
    async (proposalOrTrade) => {
      if (!proposalOrTrade) return;

      const relatedTrade = trades.find(
        (tr) =>
          tr.id === proposalOrTrade.tradeId ||
          tr.chatProposalId === proposalOrTrade.id ||
          tr.id === proposalOrTrade.id
      );

      if (relatedTrade?.status === 'completed' || proposalOrTrade._tradeRemoved) {
        return;
      }

      const requestedId =
        proposalOrTrade.requestedPuzzleId ||
        proposalOrTrade.puzzleTargetId ||
        relatedTrade?.requestedPuzzleId ||
        relatedTrade?.requestedPuzzle?.id ||
        null;

      const offeredId =
        proposalOrTrade.offeredPuzzleId ||
        proposalOrTrade.puzzleOfferedId ||
        relatedTrade?.offeredPuzzleId ||
        relatedTrade?.offeredPuzzle?.id ||
        null;

      const targetTitle =
        proposalOrTrade.puzzleTargetTitle ||
        relatedTrade?.requestedPuzzle?.title ||
        null;

      const offeredTitle =
        proposalOrTrade.puzzleOfferedTitle ||
        relatedTrade?.offeredPuzzle?.title ||
        null;

      const matchedPuzzles = puzzles.filter((puzzle) => {
        if (requestedId && puzzle.id === requestedId) return true;
        if (offeredId && puzzle.id === offeredId) return true;
        if (
          !requestedId &&
          !offeredId &&
          ((targetTitle &&
            puzzle.title?.trim().toLowerCase() === targetTitle.trim().toLowerCase() &&
            puzzle.userId === proposalOrTrade.receiverId) ||
            (offeredTitle &&
              puzzle.title?.trim().toLowerCase() === offeredTitle.trim().toLowerCase() &&
              puzzle.userId === proposalOrTrade.senderId))
        ) {
          return true;
        }
        return false;
      });

      const idsToRemove = new Set(matchedPuzzles.map((p) => p.id));
      if (requestedId) idsToRemove.add(requestedId);
      if (offeredId) idsToRemove.add(offeredId);

      setPuzzles((prev) =>
        prev.filter(
          (puzzle) =>
            !idsToRemove.has(puzzle.id) ||
            puzzle.userId === authenticatedUserId
        )
      );

      if (idsToRemove.size > 0) {
        setFavorites((prev) => {
          if (Array.isArray(prev)) {
            return prev.filter((id) => !idsToRemove.has(id));
          }
          const next = {};
          Object.entries(prev || {}).forEach(([userId, favIds]) => {
            next[userId] = Array.isArray(favIds)
              ? favIds.filter((id) => !idsToRemove.has(id))
              : [];
          });
          return next;
        });
      }

      const completedAt = proposalOrTrade.completedAt || Date.now();

      if (relatedTrade?.id) {
        setTrades((prev) =>
          prev.map((tr) =>
            tr.id === relatedTrade.id ? { ...tr, status: 'completed', completedAt } : tr
          )
        );
      }

      setProposals((prev) =>
        prev.map((prop) =>
          prop.id === proposalOrTrade.id ||
          (relatedTrade?.id && prop.tradeId === relatedTrade.id)
            ? { ...prop, status: 'completed', completedAt }
            : prop
        )
      );

      if (authenticatedUserId && idsToRemove.size > 0) {
        for (const puzzleId of idsToRemove) {
          updateDoc(doc(db, 'users', authenticatedUserId), {
            favorites: arrayRemove(puzzleId),
          }).catch(() => {});
        }
      }

      if (relatedTrade?.id && isFirestoreDocId(relatedTrade.id)) {
        updateDoc(doc(db, 'trades', relatedTrade.id), {
          status: 'completed',
          completedAt,
        }).catch((err) =>
          console.error('Error marcando trade como completado:', err)
        );
      }

    },
    [authenticatedUserId, puzzles, trades, setPuzzles, setFavorites, setProposals, setTrades]
  );

  return {
    trades,
    setTrades,
    proposals,
    setProposals,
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
  };
}