import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Navigate, Routes, Route, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/authState'
import { ToastProvider } from './context/ToastProvider'
import { PlayerProvider } from './context/PlayerProvider'
import Navbar from './components/layout/Navbar'
import ErrorBoundary from './components/layout/ErrorBoundary'
import SiteFooter from './components/layout/SiteFooter'
import GlobalShortcuts from './components/layout/GlobalShortcuts'
import MobileBottomNav from './components/layout/MobileBottomNav'
import { NumericRoute, PatternRoute } from './components/layout/ParamRoutes'
import RouteFocus from './components/layout/RouteFocus'
import ScrollManager from './components/layout/ScrollManager'
import { Button } from './components/ui'
import Skeleton, { SkeletonTheme } from 'react-loading-skeleton'
import 'react-loading-skeleton/dist/skeleton.css'
import { hideBootSplash, scheduleBootSplashFallback } from './utils/bootSplash'
import { expectsSession, rememberSessionStatus } from './utils/sessionHint'
import { startActivity } from './utils/pageActivity'
import { isSessionUnsettled } from './utils/unsettledSession'
import { KOPIS_ID_PATTERN, SETLIST_ID_PATTERN } from './utils/concert'
import { isPendingAllowedPath, VERIFY_PENDING_PATH } from './utils/authRedirect'

const BrandLandingPage = lazy(() => import('./pages/BrandLandingPage'))
const CommunityPage = lazy(() => import('./pages/CommunityPage'))
const RatingHistoryPage = lazy(() => import('./pages/RatingHistoryPage'))
const PostWritePage = lazy(() => import('./pages/PostWritePage'))
const PostDetailPage = lazy(() => import('./pages/PostDetailPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const SignupPage = lazy(() => import('./pages/SignupPage'))
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage'))
const SocialSignupPage = lazy(() => import('./pages/SocialSignupPage'))
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'))
const VerifyEmailPendingPage = lazy(() => import('./pages/VerifyEmailPendingPage'))
const FindAccountPage = lazy(() => import('./pages/FindAccountPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const ProfileEditPage = lazy(() => import('./pages/ProfileEditPage'))
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'))
const ArtistPage = lazy(() => import('./pages/ArtistPage'))
const ArtistSongsPage = lazy(() => import('./pages/ArtistSongsPage'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const SongsPage = lazy(() => import('./pages/SongsPage'))
const DigPage = lazy(() => import('./pages/DigPage'))
const SongDetailPage = lazy(() => import('./pages/SongDetailPage'))
const AlbumDetailPage = lazy(() => import('./pages/AlbumDetailPage'))
const ReviewDetailPage = lazy(() => import('./pages/ReviewDetailPage'))
const ListsPage = lazy(() => import('./pages/ListsPage'))
const ListDetailPage = lazy(() => import('./pages/ListDetailPage'))
const ListEditorPage = lazy(() => import('./pages/ListEditorPage'))
const RankingsPage = lazy(() => import('./pages/RankingsPage'))
const NewReleasesPage = lazy(() => import('./pages/NewReleasesPage'))
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'))
const MembersPage = lazy(() => import('./pages/MembersPage'))
const ConcertsPage = lazy(() => import('./pages/ConcertsPage'))
const ConcertDetailPage = lazy(() => import('./pages/ConcertDetailPage'))
const SetlistDetailPage = lazy(() => import('./pages/SetlistDetailPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'))
const AdminArtistsPage = lazy(() => import('./pages/AdminArtistsPage'))
const AdminArtistDetailPage = lazy(() => import('./pages/AdminArtistDetailPage'))
const AdminOverviewPage = lazy(() => import('./pages/AdminOverviewPage'))
const AdminDigPage = lazy(() => import('./pages/AdminDigPage'))
const AdminContentPage = lazy(() => import('./pages/AdminContentPage'))
const AdminCatalogPage = lazy(() => import('./pages/AdminCatalogPage'))
const AdminReportsPage = lazy(() => import('./pages/AdminReportsPage'))
const AdminJobsPage = lazy(() => import('./pages/AdminJobsPage'))
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'))
const AdminUserDetailPage = lazy(() => import('./pages/AdminUserDetailPage'))
const AdminAuditPage = lazy(() => import('./pages/AdminAuditPage'))

// 화면 조각을 받는 동안 보여 주는 자리표시자. 그동안 메뉴바 로고 파형도 함께 움직임
function RouteFallback() {
  useEffect(() => startActivity(), [])
  return (
    <div className="mx-auto max-w-[1200px] px-5 pt-8 md:px-10" aria-busy="true">
      <Skeleton height={32} width={240} />
      <Skeleton height={200} borderRadius={8} className="mt-6" />
    </div>
  )
}

// 세션 복구 요청이 서버에 닿지 못한 동안 로그인이 필요한 화면과 회원의 홈. 로그인 화면·랜딩으로 보내지 않고 연결을 기다림
function SessionOffline() {
  const { retrySession } = useAuth()
  return (
    <div className="mx-auto max-w-[1200px] px-5 pt-8 md:px-10">
      <h1 className="text-headline font-bold leading-tight text-mb-text">로그인 상태를 확인하지 못했습니다</h1>
      <p role="status" className="mt-2 text-body text-mb-text-2">서버에 연결하지 못했습니다. 연결되면 자동으로 다시 확인합니다.</p>
      <Button variant="secondary" onClick={retrySession} className="mt-4">다시 시도</Button>
    </div>
  )
}

// Suspense 안에 두어 첫 화면 조각을 받은 뒤에만 마운트. 로그인 단서가 있는 기기만 세션 복구까지 시작 화면 유지,
// 단서가 없으면(첫 방문 등) 비로그인 화면을 먼저 보이고 세션이 확인되면 그때 반영
export function BootSplashRelease() {
  const { loading } = useAuth()
  const waitForSession = loading && expectsSession()
  useEffect(() => {
    if (!waitForSession) hideBootSplash()
  }, [waitForSession])
  return null
}

// 다음 방문에서 시작 화면이 세션 복구를 기다릴지 정할 단서 기록
export function SessionHintRecorder() {
  const { status } = useAuth()
  useEffect(() => {
    rememberSessionStatus(status)
  }, [status])
  return null
}

// 라우트 이동 시 오류 경계를 자동 초기화해 내비게이션으로 복구 가능하게 유지
function RouteErrorBoundary({ children }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
}

// 로그인 상태에 따른 첫 화면 분기
export const HomeRoute = () => {
  const { user, loading, status } = useAuth()

  // 로그인 단서가 있는 기기는 세션이 확인될 때까지 랜딩 대신 자리표시자, 서버에 닿지 못했으면 연결 안내. 단서가 없으면 비로그인으로 보고 랜딩부터
  if (isSessionUnsettled({ loading, status })) return loading ? <RouteFallback /> : <SessionOffline />
  return user ? <Dashboard /> : <BrandLandingPage />
}

// 이메일 인증 전인 비밀번호 가입 계정은 인증을 마칠 때까지 대기 화면에만 머묾. 공개 화면도 포함
const EmailVerificationGate = ({ children }) => {
  const { user } = useAuth()
  const { pathname } = useLocation()

  if (user?.emailVerificationPending && !isPendingAllowedPath(pathname)) {
    return <Navigate to={VERIFY_PENDING_PATH} replace />
  }
  return children
}

export const ProtectedRoute = ({ children }) => {
  const { user, loading, status } = useAuth()
  const location = useLocation()

  if (loading) return <RouteFallback />
  if (status === 'offline') return <SessionOffline />
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return children
}

// 관리자가 아니면 로그인 여부와 상관없이 관리 화면이 있다는 사실도 드러내지 않도록 404
export const AdminRoute = ({ children }) => {
  const { user, loading, status } = useAuth()
  const location = useLocation()
  const isAdmin = user?.role === 'ADMIN'
  // 관리 화면을 보던 창에서 세션이 끝나면(다른 창의 로그아웃, 세션 만료) 404가 아니라 보호 화면처럼 로그인 화면
  const [wasAdmin, setWasAdmin] = useState(isAdmin)
  if (isAdmin && !wasAdmin) setWasAdmin(true)

  if (loading) return <RouteFallback />
  if (status === 'offline') return <SessionOffline />
  if (!user && wasAdmin) return <Navigate to="/login" replace state={{ from: location }} />
  return isAdmin ? children : <NotFoundPage />
}

// 경로(pathname)가 바뀔 때만 본문에 짧은 진입 페이드를 걸고, 애니메이션 종료 뒤 클래스를 지워 sticky·fixed 간섭 방지
function RouteTransition({ children }) {
  const { pathname } = useLocation()
  const lastPathRef = useRef(pathname)
  const nodeRef = useRef(null)

  useLayoutEffect(() => {
    const prev = lastPathRef.current
    if (prev === pathname) return
    lastPathRef.current = pathname
    // 온보딩 단계 이동은 자체 방향 슬라이드 사용
    if (prev.startsWith('/welcome') && pathname.startsWith('/welcome')) return
    const node = nodeRef.current
    if (!node) return
    node.classList.remove('mb-page-in')
    void node.offsetWidth
    node.classList.add('mb-page-in')
  }, [pathname])

  return (
    <div
      ref={nodeRef}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.classList.remove('mb-page-in')
      }}
    >
      {children}
    </div>
  )
}

function App() {
  useEffect(() => {
    scheduleBootSplashFallback()
  }, [])

  return (
    <AuthProvider>
      <ToastProvider>
      <PlayerProvider>
      <SkeletonTheme enableAnimation={false} baseColor="var(--mb-border)" highlightColor="var(--mb-surface-2)">
        <div className="min-h-screen bg-mb-bg text-mb-text antialiased">
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[60] focus:rounded-lg focus:bg-mb-surface focus:px-3 focus:py-2">본문으로 건너뛰기</a>
          <Navbar />
          <RouteFocus />
          <ScrollManager />
          {/* 화면 전환 중 본문이 잠깐 짧아져도 푸터가 첫 화면 안으로 올라오지 않도록 최소 높이 확보 */}
          <main id="main" className="min-h-dvh">
          <RouteErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
          <BootSplashRelease />
          <EmailVerificationGate>
          <RouteTransition>
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            {/* 확정 전 비교용으로 쓰던 주소. 첫 화면으로 옮겨 감 */}
            <Route path="/landing" element={<Navigate to="/" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/signup/social" element={<SocialSignupPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route
              path={VERIFY_PENDING_PATH}
              element={(
                <ProtectedRoute>
                  <VerifyEmailPendingPage />
                </ProtectedRoute>
              )}
            />
            <Route path="/find-account" element={<FindAccountPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/songs" element={<SongsPage />} />
            <Route path="/dig" element={<DigPage />} />
            <Route path="/dig/weekly" element={<DigPage />} />
            <Route path="/dig/saved" element={<DigPage />} />
            <Route path="/songs/:itunesTrackId" element={<NumericRoute param="itunesTrackId" remount><SongDetailPage /></NumericRoute>} />
            <Route path="/albums/:itunesCollectionId" element={<NumericRoute param="itunesCollectionId" remount><AlbumDetailPage /></NumericRoute>} />
            <Route path="/reviews" element={<ReviewsPage />} />
            <Route path="/reviews/:reviewId" element={<NumericRoute param="reviewId"><ReviewDetailPage /></NumericRoute>} />
            <Route path="/lists" element={<ListsPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route
              path="/lists/new"
              element={(
                <ProtectedRoute>
                  <ListEditorPage />
                </ProtectedRoute>
              )}
            />
            <Route path="/lists/:listId" element={<NumericRoute param="listId"><ListDetailPage /></NumericRoute>} />
            <Route
              path="/lists/:listId/edit"
              element={(
                <ProtectedRoute>
                  <NumericRoute param="listId"><ListEditorPage /></NumericRoute>
                </ProtectedRoute>
              )}
            />
            <Route path="/rankings" element={<RankingsPage />} />
            <Route path="/new-releases" element={<NewReleasesPage />} />
            <Route path="/concerts" element={<ConcertsPage />} />
            <Route path="/concerts/:kopisId" element={<PatternRoute param="kopisId" pattern={KOPIS_ID_PATTERN}><ConcertDetailPage /></PatternRoute>} />
            <Route path="/setlists/:setlistId" element={<PatternRoute param="setlistId" pattern={SETLIST_ID_PATTERN}><SetlistDetailPage /></PatternRoute>} />
            <Route path="/community" element={<CommunityPage />} />
            {/* 예전 목록 주소. 글 상세·글쓰기는 공유 미리보기·신고 링크가 쓰는 /board 아래 그대로 */}
            <Route path="/board" element={<Navigate to="/community" replace />} />
            <Route
              path="/board/write"
              element={(
                <ProtectedRoute>
                  <PostWritePage />
                </ProtectedRoute>
              )}
            />
            <Route path="/board/:postId" element={<NumericRoute param="postId" remount><PostDetailPage /></NumericRoute>} />

            <Route
              path="/profile"
              element={(
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              )}
            />
            <Route
              path="/profile/edit"
              element={(
                <ProtectedRoute>
                  <ProfileEditPage />
                </ProtectedRoute>
              )}
            />
            <Route path="/welcome" element={<Navigate to="/welcome/1" replace />} />
            <Route
              path="/welcome/:step"
              element={(
                <ProtectedRoute>
                  <OnboardingPage />
                </ProtectedRoute>
              )}
            />
            <Route path="/users/:userId" element={<NumericRoute param="userId"><UserProfilePage /></NumericRoute>} />
            <Route path="/users/:userId/history" element={<NumericRoute param="userId"><RatingHistoryPage /></NumericRoute>} />
            <Route path="/artists/:artistName" element={<ArtistPage />} />
            <Route path="/artists/:artistId/songs" element={<NumericRoute param="artistId" remount><ArtistSongsPage /></NumericRoute>} />
            <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="dig" element={<AdminDigPage />} />
              <Route path="content" element={<AdminContentPage />} />
              <Route path="catalog" element={<AdminCatalogPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="users/:userId" element={<NumericRoute param="userId" remount><AdminUserDetailPage /></NumericRoute>} />
              <Route path="artists" element={<AdminArtistsPage />} />
              <Route path="artists/:artistId" element={<NumericRoute param="artistId" remount><AdminArtistDetailPage /></NumericRoute>} />
              <Route path="jobs" element={<AdminJobsPage />} />
              <Route path="audit" element={<AdminAuditPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          </RouteTransition>
          </EmailVerificationGate>
          </Suspense>
          </RouteErrorBoundary>
          </main>
          <SiteFooter />
          <MobileBottomNav />
          <GlobalShortcuts />
          <SessionHintRecorder />
        </div>
      </SkeletonTheme>
      </PlayerProvider>
      </ToastProvider>
    </AuthProvider>
  )
}

export default App
