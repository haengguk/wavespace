import { matchPath } from 'react-router-dom'
import { expectsSession } from './sessionHint'

// 회원이 오가는 화면의 코드 조각. App의 lazy와 같은 함수를 써서 미리 받은 조각을 그대로 사용
export const loadLanding = () => import('../pages/BrandLandingPage')
export const loadDashboard = () => import('../pages/Dashboard')
export const loadLogin = () => import('../pages/LoginPage')
export const loadSongs = () => import('../pages/SongsPage')
export const loadSongDetail = () => import('../pages/SongDetailPage')
export const loadAlbumDetail = () => import('../pages/AlbumDetailPage')
export const loadArtist = () => import('../pages/ArtistPage')
export const loadArtistSongs = () => import('../pages/ArtistSongsPage')
export const loadReviews = () => import('../pages/ReviewsPage')
export const loadReviewDetail = () => import('../pages/ReviewDetailPage')
export const loadCommunity = () => import('../pages/CommunityPage')
export const loadPostDetail = () => import('../pages/PostDetailPage')
export const loadLists = () => import('../pages/ListsPage')
export const loadListDetail = () => import('../pages/ListDetailPage')
export const loadListEditor = () => import('../pages/ListEditorPage')
export const loadDig = () => import('../pages/DigPage')
export const loadRankings = () => import('../pages/RankingsPage')
export const loadNewReleases = () => import('../pages/NewReleasesPage')
export const loadConcerts = () => import('../pages/ConcertsPage')
export const loadConcertDetail = () => import('../pages/ConcertDetailPage')
export const loadMembers = () => import('../pages/MembersPage')
export const loadProfile = () => import('../pages/ProfilePage')
export const loadUserProfile = () => import('../pages/UserProfilePage')

const loadHome = () => (expectsSession() ? loadDashboard() : loadLanding())

// 위에서부터 먼저 맞는 주소. 관리·가입·글쓰기처럼 드물게 여는 화면은 누를 때 받음
const PAGES = [
    ['/', loadHome],
    ['/login', loadLogin],
    ['/songs', loadSongs],
    ['/songs/:id', loadSongDetail],
    ['/albums/:id', loadAlbumDetail],
    ['/artists/:id/songs', loadArtistSongs],
    ['/artists/:name', loadArtist],
    ['/reviews', loadReviews],
    ['/reviews/:id', loadReviewDetail],
    ['/community', loadCommunity],
    ['/board/:id', loadPostDetail],
    ['/lists', loadLists],
    ['/lists/new', loadListEditor],
    ['/lists/:id', loadListDetail],
    ['/dig/*', loadDig],
    ['/rankings', loadRankings],
    ['/new-releases', loadNewReleases],
    ['/concerts', loadConcerts],
    ['/concerts/:id', loadConcertDetail],
    ['/members', loadMembers],
    ['/profile', loadProfile],
    ['/users/:id', loadUserProfile],
]

// 첫 화면이 뜬 뒤 쉬는 동안 받는 순서. 어느 화면에서든 가장 많이 옮겨 가는 곡·앨범·아티스트부터.
// 회원 화면은 로그인한 적이 있는 기기에서만
const COMMON = [loadSongDetail, loadArtist, loadAlbumDetail, loadSongs, loadReviews, loadReviewDetail, loadCommunity, loadPostDetail, loadLists, loadListDetail]
const MEMBER = [loadDashboard, loadDig, loadProfile, loadUserProfile]
const GUEST = [loadLogin]
const CONCURRENCY = 3
const IDLE_TIMEOUT_MS = 2_000

const started = new Set()

// 실패는 조용히 넘기고 다음 기회에 다시 받음. 화면이 실제로 막히면 오류 경계가 안내
const prefetch = (load) => {
    if (started.has(load)) return Promise.resolve()
    started.add(load)
    return load().then(() => {}, () => { started.delete(load) })
}

export const pageLoaderFor = (pathname) => PAGES.find(([pattern]) => matchPath(pattern, pathname))?.[1]

// 마우스가 올라오거나 손가락이 닿거나 키보드 초점이 온 링크의 화면. 누르기까지의 짧은 틈에 받기 시작
const handleIntent = (event) => {
    const link = event.target.closest?.('a[href]')
    if (!link || link.origin !== window.location.origin || link.hasAttribute('download')) return
    const load = pageLoaderFor(link.pathname)
    if (load) prefetch(load)
}

const savesData = () => {
    const { saveData, effectiveType } = navigator.connection ?? {}
    return Boolean(saveData) || /2g$/.test(effectiveType ?? '')
}

const whenIdle = (run) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
    else setTimeout(run, IDLE_TIMEOUT_MS)
}

// 한꺼번에 받아 보고 있는 화면의 그림과 응답을 밀어내지 않도록 몇 개씩 이어 받음
const prefetchAll = async () => {
    const queue = [...COMMON, ...(expectsSession() ? MEMBER : GUEST)]
    const worker = async () => {
        while (queue.length > 0) await prefetch(queue.shift())
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker))
}

// 해외를 거치는 연결은 조각 하나에 0.2초 넘게 걸려, 누른 뒤에 받으면 그동안 화면이 그대로 멈춰 있음
export function startPagePrefetch() {
    const options = { capture: true, passive: true }
    document.addEventListener('pointerover', handleIntent, options)
    document.addEventListener('focusin', handleIntent, options)
    if (savesData()) return
    const start = () => whenIdle(prefetchAll)
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
}
