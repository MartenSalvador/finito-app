import { lazy, Suspense, useEffect, useCallback, useMemo } from 'react';

const ExploreView = lazy(() => import('../views/ExploreView'));
const PublishView = lazy(() => import('../views/PublishView'));
const FavoritesView = lazy(() => import('../views/FavoritesView'));
const MessagesView = lazy(() => import('../views/MessagesView'));
const ProfileView = lazy(() => import('./profile/ProfileView'));
const UserProfileView = lazy(() => import('../views/UserProfileView'));
const TradeRequestsView = lazy(() => import('../views/TradeRequestsView'));
const FeedbackInboxView = lazy(() => import('../views/FeedbackInboxView'));
const ReportsInboxView = lazy(() => import('../views/ReportsInboxView'));

export default function MainViews({
  activeTab,
  previousTab,
  viewedUserId,
  currentUser,
  users,
  puzzles,
  trades,
  completedPuzzles,
  badgesCatalog,
  userBadges,
  favorites,
  proposals,
  setProposals,
  inboxNavigationVersion,
  profileNavigationVersion,
  blockedUserIds = [],
  onBlockUser,
  onUnblockUser,
  onReportUser,
  selectedProposalId,
  onClearSelectedProposal,
  setTradeModalPuzzle,
  setIsLoggedIn,
  onLogout,
  onDeleteAccount,
  onTabChange,
  onOpenUserProfile,
  onUpdateProfile,
  onToggleFavorite,
  onAddPuzzle,
  onDeletePuzzle,
  onUpdatePuzzle,
  onAddCompletedPuzzle,
  onDeleteCompletedPuzzle,
  onAcceptTrade,
  onRejectTrade,
  onCancelTrade,
  onOpenChat,
  onConfirmTrade,
  onSendFeedback,
  isAdmin = false,
  completedPuzzlePageState = { hasMore: false, isLoading: false },
  onLoadMoreCompletedPuzzles,
  onLoadMorePuzzles,
  hasMorePuzzles = false,
  isLoadingMorePuzzles = false,
  puzzleLoadMoreError = '',
  lang,
  t,
}) {
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [activeTab, profileNavigationVersion]);

  const blockedSet = useMemo(
    () =>
      new Set(
        (Array.isArray(blockedUserIds) ? blockedUserIds : []).map((id) =>
          String(id)
        )
      ),
    [blockedUserIds]
  );

  const visiblePuzzles = useMemo(() => {
    if (!Array.isArray(puzzles)) return [];
    if (blockedSet.size === 0) return puzzles;
    return puzzles.filter(
      (p) => p?.userId == null || !blockedSet.has(String(p.userId))
    );
  }, [puzzles, blockedSet]);

  const handleBackFromUserProfile = useCallback(() => {
    onTabChange?.(previousTab || 'explore');
  }, [onTabChange, previousTab]);

  const handleTradeFromUserProfile = useCallback(
    (puzzleToTrade) => {
      setTradeModalPuzzle?.(puzzleToTrade);
    },
    [setTradeModalPuzzle]
  );

  const viewTransitionKey =
    activeTab === 'userProfile' ? `${activeTab}-${viewedUserId || ''}` : activeTab;

  return (
    <main
      id="main-content"
      className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 bg-[#FFFFFF] text-[#18181B] transition-colors duration-300"
    >
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm text-[#6B7280]" role="status">
            {t?.loading || 'Cargando...'}
          </div>
        }
      >
      <div key={viewTransitionKey} className="animate-fade-in">
        {activeTab === 'explore' && (
          <ExploreView
            puzzles={visiblePuzzles}
            users={users}
            favorites={favorites}
            currentUser={currentUser}
            toggleFavorite={onToggleFavorite}
            setTradeModalPuzzle={setTradeModalPuzzle}
            onOpenUserProfile={onOpenUserProfile}
            onLoadMorePuzzles={onLoadMorePuzzles}
            hasMorePuzzles={hasMorePuzzles}
            isLoadingMorePuzzles={isLoadingMorePuzzles}
            puzzleLoadMoreError={puzzleLoadMoreError}
            t={t}
          />
        )}

        {activeTab === 'publish' && (
          <PublishView
            currentUser={currentUser}
            addPuzzle={onAddPuzzle}
            t={t}
          />
        )}

        {activeTab === 'favorites' && (
          <FavoritesView
            puzzles={visiblePuzzles}
            favorites={favorites}
            currentUser={currentUser}
            toggleFavorite={onToggleFavorite}
            setTradeModalPuzzle={setTradeModalPuzzle}
            setActiveTab={onTabChange}
            onOpenUserProfile={onOpenUserProfile}
            t={t}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            key={inboxNavigationVersion}
            proposals={proposals}
            setProposals={setProposals}
            currentUser={currentUser}
            puzzles={puzzles}
            users={users}
            blockedUserIds={blockedUserIds}
            onBlockUser={onBlockUser}
            onUnblockUser={onUnblockUser}
            onReportUser={onReportUser}
            selectedProposalId={selectedProposalId}
            onClearSelectedProposal={onClearSelectedProposal}
            onConfirmTrade={onConfirmTrade}
            onOpenUserProfile={onOpenUserProfile}
            lang={lang}
            t={t}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            users={users}
            puzzles={puzzles}
            completedPuzzles={completedPuzzles}
            completedPuzzlePageState={completedPuzzlePageState}
            onLoadMoreCompletedPuzzles={onLoadMoreCompletedPuzzles}
            badgesCatalog={badgesCatalog}
            userBadges={userBadges}
            onAddCompletedPuzzle={onAddCompletedPuzzle}
            onDeleteCompletedPuzzle={onDeleteCompletedPuzzle}
            setIsLoggedIn={setIsLoggedIn}
            onLogout={onLogout}
            onDeleteAccount={onDeleteAccount}
            onSendFeedback={onSendFeedback}
            onDeletePuzzle={onDeletePuzzle}
            onUpdatePuzzle={onUpdatePuzzle}
            onUpdateProfile={onUpdateProfile}
            favorites={favorites}
            toggleFavorite={onToggleFavorite}
            setTradeModalPuzzle={setTradeModalPuzzle}
            setActiveTab={onTabChange}
            t={t}
          />
        )}

        {activeTab === 'userProfile' && (
          <UserProfileView
            userId={viewedUserId}
            users={users}
            puzzles={puzzles}
            completedPuzzles={completedPuzzles}
            completedPuzzlePageState={completedPuzzlePageState}
            onLoadMoreCompletedPuzzles={onLoadMoreCompletedPuzzles}
            badgesCatalog={badgesCatalog}
            userBadges={userBadges}
            currentUser={currentUser}
            favorites={favorites}
            toggleFavorite={onToggleFavorite}
            onBack={handleBackFromUserProfile}
            onOpenUserProfile={onOpenUserProfile}
            onTrade={handleTradeFromUserProfile}
            t={t}
          />
        )}

        {activeTab === 'trades' && (
          <TradeRequestsView
            incomingTrades={trades}
            trades={trades}
            puzzles={puzzles}
            users={users}
            currentUser={currentUser}
            favorites={favorites}
            toggleFavorite={onToggleFavorite}
            onAcceptTrade={onAcceptTrade}
            onRejectTrade={onRejectTrade}
            onCancelTrade={onCancelTrade}
            onOpenChat={onOpenChat}
            onOpenUserProfile={onOpenUserProfile}
            t={t}
          />
        )}
        {activeTab === 'feedback' && isAdmin && <FeedbackInboxView t={t} />}
        {activeTab === 'reports' && isAdmin && <ReportsInboxView t={t} />}
      </div>
      </Suspense>
    </main>
  );
}