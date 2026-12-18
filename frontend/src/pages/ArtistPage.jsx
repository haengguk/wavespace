import { useState, useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import {
    BackButton, Button, Card, CoverCard, EmptyState, ErrorNotice, SectionHeader, Shelf, Skeleton, Tabs, TrackRow, tabPanelProps,
} from '../components/ui'
import { isDirectEntry, replacedState } from '../utils/directEntry'
import { logError } from '../utils/logError'
import { releaseTitle, splitReleaseName } from '../utils/release'
import { toneSourceUrl } from '../utils/coverTone'
import { rememberScroll, scrollKeyOf } from '../utils/scrollPositions'
import { focusButton, focusHeading } from '../utils/viewFocus'
import ReviewPrompt from '../components/song/ReviewPrompt'
import useRatingFilter from '../components/song/useRatingFilter'
import { isCanceled } from '../hooks/useApiData'
import { useApiList } from '../hooks/useApiList'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery, { BELOW_LG } from '../hooks/useMediaQuery'
import ArtistConcerts from '../components/concert/ArtistConcerts'
import ConcertRow from '../components/concert/ConcertRow'
import ArtistHero from '../components/artist/ArtistHero'
import SongPreviewButton from '../components/artist/SongPreviewButton'
import useSongPreview from '../components/artist/useSongPreview'
import ArtistReviewsTab from '../components/artist/ArtistReviewsTab'
import ReviewRows from '../components/review/ReviewRows'
import ArtistInfoCard from '../components/artist/ArtistInfoCard'
import ArtistLists from '../components/artist/ArtistLists'
import SimilarArtists from '../components/artist/SimilarArtists'
import useSimilarArtists from '../components/artist/useSimilarArtists'
import ArtistHeadActions from '../components/artist/ArtistHeadActions'
import HeadAverage from '../components/song/HeadAverage'
import MetaParts from '../components/song/MetaParts'
import { HEAD_SCORE } from '../components/song/headClass'
import { MyRating } from '../components/song/RatingSummary'
import { useAuth } from '../context/authState'
import useArtistPreview from '../components/artist/useArtistPreview'
import useArtistMedia from '../components/artist/useArtistMedia'
import { useArtistReviews } from '../components/artist/useArtistReviews'
import { genreLabel } from '../utils/genreLabel'
import { formatRating } from '../utils/rating'
import { hasReviewText } from '../utils/reviewText'

const TAB_KEYS = ['home', 'albums', 'concerts', 'reviews']
// lg부터 오른쪽 320px 칸이 생겨 본문이 좁아지므로 세 칸, 넷은 xl부터
const ALBUM_GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 md:gap-x-6 lg:grid-cols-3 xl:grid-cols-4'
const SECTION_TITLE = 'mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text'
// 홈 탭의 인기 곡. 나머지는 전체 화면(/artists/{id}/songs)에서
const HOME_TRACK_COUNT = 5
// 홈 탭은 앨범·싱글 및 EP를 한 줄씩만. 네 장이 들어가지 않는 lg에서는 넷째를 숨겨 한 줄 유지
const HOME_ALBUM_COUNT = 4
const HOME_ALBUM_SHELF = 'md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 lg:max-xl:[&>li:nth-child(4)]:hidden'
const HOME_CONCERT_COUNT = 3
// 인기 리뷰 다섯 가운데 한 줄로 길게 쌓이는 lg 미만에서 보이는 수
const HOME_REVIEW_NARROW = 3
const HOME_LIST_COUNT = 3
// 처음 연 아티스트는 서버가 사진을 바로 모으므로 끝날 때까지 이 간격으로 다시 조회.
// 수집 큐가 밀려 오래 걸려도 약 1분(40회)에서 멈추고 다음 방문에 맡김
const PROFILE_POLL_MS = 1500
const PROFILE_POLL_MAX = 40

const albumCover = (album) => album.artworkUrl100?.replace('100x100', '300x300')
const albumYear = (album) => (album.releaseDate ? new Date(album.releaseDate).getFullYear() : null)

const mostCommon = (values) => {
    const counts = new Map()
    values.filter(Boolean).forEach((value) => counts.set(value, (counts.get(value) || 0) + 1))
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
}

// iTunes는 앨범 종류를 따로 주지 않아 이름 끝의 표기로 구분하고 화면에서는 그 꼬리를 뗌
const albumLabel = (album) => splitReleaseName(album.collectionName ?? '')

// Apple Music 디스코그래피처럼 정규 앨범과 싱글·EP를 따로 묶음. 순서는 서버의 최신순 유지
function splitAlbums(albums) {
    const full = []
    const short = []
    albums.forEach((album) => (albumLabel(album).kind === '앨범' ? full : short).push(album))
    return { full, short }
}

const albumCard = (album) => {
    const { title, kind } = albumLabel(album)
    const year = albumYear(album)
    return (
        <CoverCard
            key={album.collectionId}
            to={`/albums/${album.collectionId}`}
            cover={albumCover(album)}
            title={title}
            meta={year ? `${kind} · ${year}` : kind}
        />
    )
}

// 앨범 탭: 카드 상자 없이 흰 바탕 격자. 홈은 같은 카드를 선반으로
function AlbumGrid({ albums }) {
    return (
        <ul className={ALBUM_GRID}>
            {albums.map((album) => <li key={album.collectionId} className="min-w-0">{albumCard(album)}</li>)}
        </ul>
    )
}

function ArtistContent({ artistName, artistId }) {
    useDocumentTitle(artistName)

    const [topTracks, setTopTracks] = useState([])
    const [tracksState, setTracksState] = useState('loading')
    const [tracksKey, setTracksKey] = useState(0)
    const [albums, setAlbums] = useState([])
    const [albumsState, setAlbumsState] = useState('loading')
    const [albumsKey, setAlbumsKey] = useState(0)
    const [profile, setProfile] = useState(null)
    const [profileSettled, setProfileSettled] = useState(false)
    const [concerts, setConcerts] = useState({ state: 'loading', items: [] })
    const [concertsKey, setConcertsKey] = useState(0)
    // 세트리스트 상세에 다녀와도 공연 탭이 그대로 열려 있도록 탭은 주소에 둠
    const [searchParams, setSearchParams] = useSearchParams()
    const tabParam = searchParams.get('tab')
    const tab = TAB_KEYS.includes(tabParam) ? tabParam : 'home'
    const location = useLocation()
    const navigate = useNavigate()
    const popped = useNavigationType() === 'POP'
    const [ratingFilter, setRatingFilter] = useRatingFilter()
    // 별점 필터는 리뷰 탭에만 있으므로 탭을 옮기면 주소에서 함께 지움. rating을 주면 그 별점으로 엶
    const changeTab = (key, options, rating = null) => setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        if (key === 'home') next.delete('tab')
        else next.set('tab', key)
        if (rating == null) next.delete('rating')
        else next.set('rating', rating)
        return next
    }, options)

    const tabFocusRef = useRef(null)
    const tabsTopRef = useRef(null)
    const panelRef = useRef(null)
    const lastTabRef = useRef(tab)
    const openerRef = useRef('')
    const pickedHomeRef = useRef(false)

    // 탭을 직접 고를 때는 기록을 바꾸고 위치 유지. '모두 보기'로 들어온 탭에서 홈을 고르면
    // 첫 화면 기록이 둘이 되어 뒤로 가기가 한 번 헛돌지 않도록 떠나온 첫 화면 기록으로 돌아감
    const setTab = (key, rating = null) => {
        const homeKey = location.state?.fromDetail
        if (key !== 'home' || !homeKey) {
            changeTab(key, { replace: true, state: replacedState(location) }, rating)
            return
        }
        pickedHomeRef.current = true
        rememberScroll(homeKey, Math.round(window.scrollY))
        navigate(-1)
    }

    // 홈의 '모두 보기'로 들어오면 보던 위치에 그대로 두지 않고 그 탭 머리로 부드럽게 이동.
    // 탭 줄부터 보이게 탭 위로, 싱글 및 EP만 그 구역 머리로. 뒤로 가기로 첫 화면에 돌아오도록 새 기록으로 엶.
    // opener는 누른 단추의 이름, fromDetail은 돌아갈 첫 화면의 스크롤 기록 열쇠
    const openTab = (key, opener, { focus = 'top', rating = null } = {}) => {
        const homeKey = scrollKeyOf(location)
        tabFocusRef.current = { tab: key, focus }
        openerRef.current = opener
        // 탭을 오간 뒤 스크롤하지 않았으면 이 기록의 위치가 아직 없음
        rememberScroll(homeKey, Math.round(window.scrollY))
        changeTab(key, { state: { fromDetail: homeKey } }, rating)
    }
    useEffect(() => {
        if (lastTabRef.current === tab) return
        lastTabRef.current = tab
        const pending = tabFocusRef.current
        tabFocusRef.current = null
        const pickedHome = pickedHomeRef.current
        pickedHomeRef.current = false
        const panel = panelRef.current
        const shortHeading = pending?.focus === 'short' ? document.getElementById('albums-short-heading') : null
        if (pending) {
            const target = shortHeading?.closest('section') ?? tabsTopRef.current
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
            target?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
        }
        // 직접 고른 탭에는 초점이 남음. '모두 보기'와 뒤로·앞으로 가기는 누른 단추가 사라지므로 옮김
        if (!panel || pickedHome || (!pending && !popped)) return
        if (tab === 'home' && openerRef.current && focusButton(panel, openerRef.current)) return
        focusHeading(shortHeading ?? panel.querySelector('h2'))
    }, [tab, popped])

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        let retryTimer = null
        const encoded = encodeURIComponent(artistName)

        // 사진이 없어도 화면은 쓸 수 있으므로 실패하면 앨범 커버, 이니셜 순서로 대신한다.
        // 서버가 사진·위키데이터 정보를 모으는 중(PENDING)이면 끝날 때까지 다시 받아 실제 값으로 교체.
        // 수집 중에도 먼저 저장된 사진은 응답에 실려 바로 보임
        const fetchProfile = async (attempt) => {
            try {
                const response = await api.get(`/api/artists/${encoded}/profile`, {
                    params: artistId ? { artistId } : undefined,
                    signal,
                    ...(attempt > 0 ? { background: true } : {}),
                })
                if (signal.aborted) return
                setProfile(response.data)
                const pending = response.data?.imageStatus === 'PENDING' || response.data?.infoStatus === 'PENDING'
                if (pending && attempt < PROFILE_POLL_MAX) {
                    retryTimer = setTimeout(() => fetchProfile(attempt + 1), PROFILE_POLL_MS)
                }
            } catch (error) {
                if (!isCanceled(error, signal)) logError('Failed to fetch artist profile', error)
            } finally {
                if (!signal.aborted) setProfileSettled(true)
            }
        }

        if (artistName) fetchProfile(0)
        return () => {
            controller.abort()
            clearTimeout(retryTimer)
        }
    }, [artistName, artistId])

    // 이름으로 찾으면 제목만 같은 남의 앨범이 섞이므로 iTunes 아티스트 ID로 조회.
    // 주소에 ID가 없으면 프로필이 ID를 찾을 때까지 대기, 끝내 못 찾으면 이름으로 조회
    const albumArtistId = artistId ?? profile?.itunesArtistId ?? null
    const albumIdSettled = Boolean(artistId) || profileSettled

    // 인기 곡은 전체 화면과 같은 iTunes 대표곡 순. 아티스트 ID를 끝내 모르면 이름으로 저장된 곡만.
    // 다시 시도 때 프로필 수집 대기를 처음부터 되풀이하지 않도록 프로필과 따로 조회
    useEffect(() => {
        if (!artistName || !albumIdSettled) return undefined
        const controller = new AbortController()
        const { signal } = controller
        const load = albumArtistId
            ? api.get(`/api/artists/${albumArtistId}/songs`, { signal }).then((response) => response.data.songs)
            : api.get(`/api/artists/${encodeURIComponent(artistName)}/top-tracks`, { signal }).then((response) => response.data)
        load
            .then((tracks) => {
                if (signal.aborted) return
                setTopTracks(tracks)
                setTracksState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, signal)) return
                logError('Failed to fetch artist data', error)
                setTracksState('error')
            })
        return () => controller.abort()
    }, [artistName, albumArtistId, albumIdSettled, tracksKey])

    useEffect(() => {
        if (!artistName || !albumIdSettled) return undefined
        const controller = new AbortController()
        const { signal } = controller
        api.get(`/api/artists/${encodeURIComponent(artistName)}/albums`, {
            params: albumArtistId ? { artistId: albumArtistId } : undefined,
            signal,
        })
            .then((response) => {
                if (signal.aborted) return
                setAlbums(response.data)
                setAlbumsState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, signal)) return
                logError('Failed to fetch artist albums', error)
                setAlbumsState('error')
            })
        return () => controller.abort()
    }, [artistName, albumArtistId, albumIdSettled, albumsKey])

    const state = tracksState === 'error' || albumsState === 'error'
        ? 'error'
        : tracksState === 'ready' && albumsState === 'ready' ? 'ready' : 'loading'
    // 실패한 요청만 다시 보냄
    const retryInfo = () => {
        if (tracksState === 'error') {
            setTracksState('loading')
            setTracksKey((key) => key + 1)
        }
        if (albumsState === 'error') {
            setAlbumsState('loading')
            setAlbumsKey((key) => key + 1)
        }
    }

    // 공연은 홈 미리보기와 공연 탭이 함께 쓰므로 한 번만 불러옴. 실패해도 나머지 화면은 그대로
    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        api.get(`/api/artists/${encodeURIComponent(artistName)}/concerts`, { params: artistId ? { artistId } : undefined, signal })
            .then((response) => {
                if (!signal.aborted) setConcerts({ state: 'ready', items: response.data })
            })
            .catch((error) => {
                if (isCanceled(error, signal)) return
                logError('Failed to fetch artist concerts', error)
                setConcerts({ state: 'error', items: [] })
            })
        return () => controller.abort()
    }, [artistName, artistId, concertsKey])

    const concertData = {
        ...concerts,
        retry: () => {
            setConcerts({ state: 'loading', items: [] })
            setConcertsKey((key) => key + 1)
        },
    }

    // 대표 앨범 커버: 이 아티스트 이름으로 낸 정규 앨범 → EP·싱글 → 인기 곡 커버. 앨범 API가 피처링 참여곡(남의 싱글)도 돌려주므로 거름.
    // 앨범 응답 전에는 정하지 않아 인기 곡 커버로 먼저 칠했다가 바뀌지 않게 함
    const coverUrl = useMemo(() => {
        if (albumsState === 'loading') return null
        const own = albums.filter((item) => item.artworkUrl100 && (albumArtistId && item.artistId
            ? String(item.artistId) === String(albumArtistId)
            : item.artistName?.toLowerCase() === artistName.toLowerCase()))
        const album = own.find((item) => albumLabel(item).kind === '앨범') ?? own[0]
        return album ? albumCover(album) : topTracks.find((track) => track.imageUrl)?.imageUrl ?? null
    }, [albums, albumsState, albumArtistId, artistName, topTracks])

    const discography = useMemo(() => splitAlbums(albums), [albums])
    const albumGroups = [
        { key: 'full', title: '앨범', items: discography.full },
        { key: 'short', title: '싱글 및 EP', items: discography.short },
    ].filter((group) => group.items.length > 0)

    const info = useMemo(() => {
        const years = albums.map(albumYear).filter(Boolean)
        return [
            { label: '장르', value: genreLabel(mostCommon(topTracks.map((track) => track.genre))) },
            // iTunes 앨범 중 가장 이른 발매 연도라 실제 데뷔와 다를 수 있음
            { label: '첫 발매', value: years.length > 0 ? `${Math.min(...years)}년` : null },
            { label: '앨범', value: discography.full.length > 0 ? `${discography.full.length}장` : null },
        ]
    }, [albums, discography, topTracks])

    // 주소에 ID가 없으면(이름만으로 들어온 경우) 프로필이 찾은 iTunes 아티스트 ID로 평가
    const ratingArtistId = artistId ?? profile?.itunesArtistId ?? null
    const ratingUnavailable = !ratingArtistId && profileSettled
    const reviews = useArtistReviews(artistName, ratingArtistId, profile?.image, ratingFilter)
    const preview = useArtistPreview(artistName, ratingArtistId, profileSettled)
    const similar = useSimilarArtists(artistName, ratingArtistId, profileSettled)
    const lists = useApiList(ratingArtistId
        ? `/api/artists/${encodeURIComponent(artistName)}/lists?artistId=${ratingArtistId}&size=${HOME_LIST_COUNT}`
        : null)
    const { summary, myReview } = reviews
    const rated = summary && summary.reviewCount > 0

    // 리뷰 탭은 글 있는 리뷰만이라 별점만 남긴 평가를 뺀 수
    const summaryReviewCount = rated ? (summary.writtenReviewCount ?? 0) : null
    const tabItems = useMemo(() => [
        { key: 'home', label: '홈' },
        { key: 'albums', label: '앨범' },
        { key: 'concerts', label: '공연' },
        { key: 'reviews', label: summaryReviewCount != null ? `리뷰 ${summaryReviewCount}` : '리뷰' },
    ], [summaryReviewCount])
    const { popular } = reviews
    const previewReviews = popular.error ? [] : popular.items
    // 요약에 내 평가가 함께 오므로, 그 전에는 이미 쓴 리뷰를 모른 채 첫 리뷰를 권하지 않음
    const noWrittenReviews = !popular.loading && !popular.error && previewReviews.length === 0
        && Boolean(summary) && !summary.writtenReviewCount

    const homeTracks = useMemo(() => topTracks.slice(0, HOME_TRACK_COUNT), [topTracks])
    const trackPreview = useSongPreview(homeTracks)
    const moreTracks = albumArtistId && topTracks.length > HOME_TRACK_COUNT

    const hasInfo = info.some((item) => item.value)
    const media = useArtistMedia(profile)
    // 머리 색: 읽을 수 있는 아티스트 사진(Fanart)이면 프로필 직후 바로, 아니면(위키미디어) 대표 앨범 커버.
    // 프로필이 오기 전에는 사진 유무를 몰라 정하지 않음(앨범 커버 색으로 칠했다가 사진 색으로 바뀌지 않게)
    const headTone = !profileSettled ? null : toneSourceUrl(media.photoSrc) ? media.photoSrc : coverUrl
    // 분포를 그릴 수 없고 다른 정보도 없으면 제목만 남으므로 카드째 뺌
    const showInfoCard = !ratingUnavailable || hasInfo || Boolean(profile?.info || media.photo || media.banner)
    const home = tab === 'home'
    const showConcerts = concerts.state === 'ready' && concerts.items.length > 0
    // 막대로 별점 고르기. 홈은 돌아올 수 있게 새 기록으로, 앨범·공연 탭은 탭을 고를 때처럼 기록을 바꿔 리뷰 탭을 엶.
    // 글 리뷰가 없으면 열 목록이 없으므로 수치만 보임
    const pickRating = (rating) => {
        if (home) openTab('reviews', `${formatRating(rating)}점 `, { rating })
        else if (tab === 'reviews') setRatingFilter(rating)
        else setTab('reviews', rating)
    }
    const onSelectRating = summary?.writtenReviewCount > 0 ? pickRating : undefined

    const { user } = useAuth()
    const belowLg = useMediaQuery(BELOW_LG)
    const myRatingProps = {
        myRating: Number(myReview?.rating) || 0,
        onQuickRate: reviews.handleQuickRate,
        ratingBusy: reviews.quickRatingBusy,
        ratingError: reviews.quickRatingError,
        locked: reviews.myReviewPending,
        onDelete: reviews.deleteMyReview,
        deleting: reviews.myReviewDeleting,
        withText: hasReviewText(myReview),
        signedIn: Boolean(user),
    }
    // 머리 메타 줄: 정보 카드의 iTunes 값 가운데 짧은 것만
    const valueOf = (label) => info.find((item) => item.label === label)?.value
    const metaParts = [
        valueOf('장르'),
        valueOf('첫 발매') && `${valueOf('첫 발매')} 첫 발매`,
        valueOf('앨범') && `앨범 ${valueOf('앨범')}`,
    ].filter(Boolean)
    const direct = isDirectEntry(location)
    const goBack = () => (direct ? navigate('/songs') : navigate(-1))

    return (
        <div className="pb-8 md:pb-16">
            <ArtistHero
                artistName={artistName}
                media={media}
                pending={!profileSettled}
                toneSource={headTone}
                top={<BackButton onClick={goBack} label={direct ? '음악' : '뒤로'} />}
                // 정보가 늦게 와도 버튼 줄이 밀리지 않도록 불러오는 동안 한 줄 자리 유지
                meta={metaParts.length > 0 ? <MetaParts parts={metaParts} /> : state === 'loading' ? '\u00a0' : ''}
                score={!ratingUnavailable && (
                    <div className={HEAD_SCORE}>
                        {rated && <HeadAverage value={summary.averageRating} />}
                        {summary && <span className="text-sm text-mb-text-2">{rated ? `평가 ${summary.reviewCount}개` : '아직 평가가 없습니다'}</span>}
                        {/* 빨간 오류 글자는 색·사진 머리 위에서 대비가 모자라 흰 면 위에 */}
                        {!summary && reviews.ratings.state === 'error' && (
                            <ErrorNotice className="rounded-md bg-white px-2.5 py-1.5">평점 정보를 불러오지 못했습니다.</ErrorNotice>
                        )}
                    </div>
                )}
                actions={<ArtistHeadActions artistName={artistName} artistId={ratingArtistId} photo={profile?.image} idSettled={profileSettled} preview={preview} reviews={reviews} />}
            />

            <div className="mx-auto max-w-[1200px] px-5 md:px-10">
                {state === 'error' && (
                    <div className="mt-8 flex items-center gap-2">
                        <ErrorNotice>아티스트 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={retryInfo}>다시 시도</Button>
                    </div>
                )}

                {state === 'loading' && (
                    <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy="true">
                        <div>
                            <Skeleton height={28} width={120} />
                            <Skeleton height={200} borderRadius={8} className="mt-3" />
                        </div>
                        <div className="hidden lg:block">
                            <Skeleton height={192} borderRadius={8} />
                            <Skeleton height={240} borderRadius={8} className="mt-6" />
                        </div>
                    </div>
                )}

                {state === 'ready' && (
                    <>
                        <div ref={tabsTopRef} className="scroll-mt-20" aria-hidden="true" />
                        <Tabs className="mt-2 md:mt-3" label="아티스트 탭" idBase="artist" value={tab} onChange={setTab} items={tabItems} />

                        {/* 넓은 화면은 사이드가 두 행에 걸치므로 남는 높이는 둘째 행(1fr)이 받아 인기 곡과 나머지 사이가 벌어지지 않음.
                            좁은 화면 홈은 사이드를 풀어(contents) 정보를 담긴 리스트 뒤로 보냄 */}
                        <div ref={panelRef} {...tabPanelProps('artist', tab)} className="mt-6 grid grid-cols-1 gap-y-12 md:mt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:gap-x-12">
                            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
                                {home ? (
                                    <>
                                        {/* 좁은 화면은 얇은 한 줄로 맨 위. 초점과 낭독도 보이는 순서를 따르도록 사이드에서 order로 올리지 않고 여기에 그림 */}
                                        {belowLg && !ratingUnavailable && (
                                            <Card padded={false} className="mb-8 px-[18px] py-2">
                                                <MyRating density="inline" {...myRatingProps} />
                                            </Card>
                                        )}
                                        <section>
                                            <SectionHeader
                                                title="인기 곡"
                                                to={moreTracks ? `/artists/${albumArtistId}/songs` : undefined}
                                                state={{ artistName }}
                                                moreLabel="모두 보기"
                                            />
                                            {topTracks.length === 0 && albums.length > 0 ? (
                                                // 바로 아래에 앨범이 있으니 큰 빈 타일 대신 낮은 한 줄로 앨범 탭을 권함
                                                <ReviewPrompt
                                                    title="아직 리뷰된 곡이 없습니다."
                                                    description="앨범에서 곡을 골라 첫 리뷰를 남겨 주세요."
                                                    actionLabel="앨범 보기"
                                                    onAction={() => openTab('albums', '앨범 보기')}
                                                />
                                            ) : topTracks.length === 0 ? (
                                                <EmptyState title="아직 리뷰된 곡이 없습니다" description="이 아티스트의 곡에 첫 리뷰를 남겨 보세요." actionLabel="음악 찾기" actionTo="/songs" />
                                            ) : (
                                                // 수록곡 목록과 같은 흰 바탕 + 위아래·줄 사이 헤어라인
                                                <div className="divide-y divide-mb-border border-y border-mb-border">
                                                    {homeTracks.map((track, index) => (
                                                        <TrackRow
                                                            key={track.itunesTrackId ?? `id-${track.id}`}
                                                            index={index + 1}
                                                            to={`/songs/${track.itunesTrackId || track.id}`}
                                                            title={track.title}
                                                            artist={releaseTitle(track.album ?? '')}
                                                            durationMs={track.durationMs}
                                                            averageRating={track.averageRating}
                                                            reviewCount={track.reviewCount}
                                                            previewAction={<SongPreviewButton song={track} preview={trackPreview(track)} className="z-10" />}
                                                        />
                                                    ))}
                                                </div>
                                            )}
                                        </section>
                                    </>
                                ) : (
                                    // 탭을 바꿀 때 내용이 한 번에 갈아끼워지지 않도록 불투명도만 서서히
                                    <div key={tab} className="mb-tab-panel">
                                        {tab === 'concerts' ? (
                                            <ArtistConcerts artistName={artistName} artistId={artistId} concerts={concertData} />
                                        ) : tab === 'reviews' ? (
                                            <ArtistReviewsTab
                                                reviews={reviews}
                                                unavailable={ratingUnavailable}
                                                myRating={belowLg ? <MyRating density="compact" {...myRatingProps} /> : null}
                                                ratingFilter={ratingFilter}
                                                onSelectRating={onSelectRating}
                                                onClearRating={() => setRatingFilter(null)}
                                            />
                                        ) : albumGroups.length === 0 ? (
                                            <section aria-labelledby="albums-heading">
                                                <h2 id="albums-heading" className={SECTION_TITLE}>앨범</h2>
                                                <EmptyState title="앨범 정보가 없습니다" description="이 아티스트의 앨범을 찾지 못했습니다." />
                                            </section>
                                        ) : (
                                            <div className="grid gap-12">
                                                {albumGroups.map((group) => (
                                                    <section key={group.key} aria-labelledby={`albums-${group.key}-heading`} className="scroll-mt-20">
                                                        <h2 id={`albums-${group.key}-heading`} className={SECTION_TITLE}>{group.title}</h2>
                                                        <AlbumGrid albums={group.items} />
                                                    </section>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* 사이드가 화면보다 길어 고정하지 않음. 다른 탭의 좁은 화면에서는 긴 목록 아래 같은 블록이 반복되지 않도록 숨김 */}
                            <aside className={`min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 ${home ? 'max-lg:contents' : 'hidden lg:block'}`}>
                                {/* 좁은 화면은 홈 맨 위나 리뷰 탭 분포 카드에 있으므로 별 입력이 겹치지 않게 그리지 않음 */}
                                {!ratingUnavailable && !belowLg && (
                                    <Card>
                                        <MyRating {...myRatingProps} />
                                    </Card>
                                )}
                                {showInfoCard && (
                                    <div className={`max-lg:order-1 ${ratingUnavailable ? '' : 'lg:mt-6'}`}>
                                        <ArtistInfoCard
                                            summary={summary}
                                            ratingsFailed={reviews.ratings.state === 'error'}
                                            unavailable={ratingUnavailable}
                                            selectedRating={ratingFilter}
                                            onSelectRating={onSelectRating}
                                            info={profile?.info}
                                            itunesItems={info}
                                            artistName={artistName}
                                            artistId={ratingArtistId}
                                            preview={preview}
                                            media={media}
                                        />
                                    </div>
                                )}
                                <SimilarArtists similar={similar} idBase="similar-side" className="mt-8 hidden lg:block" />
                            </aside>

                            {home && (
                                // 보일 구역이 하나도 없으면 줄 간격만 남지 않게 숨김
                                <div className="grid min-w-0 grid-cols-1 gap-12 empty:hidden lg:col-start-1 lg:row-start-2 lg:content-start">
                                    {showConcerts && (
                                        <section>
                                            <SectionHeader title="다가오는 공연" onMore={() => openTab('concerts', '다가오는 공연 모두 보기')} moreLabel="모두 보기" />
                                            <ul className="divide-y divide-mb-border border-y border-mb-border">
                                                {concerts.items.slice(0, HOME_CONCERT_COUNT).map((concert) => (
                                                    <ConcertRow key={concert.kopisId} concert={concert} />
                                                ))}
                                            </ul>
                                        </section>
                                    )}

                                    {albumGroups.map((group) => (
                                        <section key={group.key}>
                                            <SectionHeader title={group.title} onMore={() => openTab('albums', `${group.title} 모두 보기`, { focus: group.key })} moreLabel="모두 보기" />
                                            <Shelf label={group.title} columns={HOME_ALBUM_SHELF} itemClassName="w-[42%] sm:w-[30%]">
                                                {group.items.slice(0, HOME_ALBUM_COUNT).map(albumCard)}
                                            </Shelf>
                                        </section>
                                    ))}

                                    {previewReviews.length > 0 && (
                                        <section>
                                            <SectionHeader title="인기 리뷰" onMore={() => openTab('reviews', '인기 리뷰 모두 보기')} moreLabel="모두 보기" />
                                            <ReviewRows
                                                reviews={previewReviews}
                                                reviewProps={reviews.reviewProps}
                                                rowClassName={(index) => (index >= HOME_REVIEW_NARROW ? 'max-lg:hidden' : undefined)}
                                            />
                                        </section>
                                    )}
                                    {noWrittenReviews && (
                                        <section>
                                            <SectionHeader title="인기 리뷰" />
                                            <ReviewPrompt
                                                title="아직 글로 남긴 리뷰가 없습니다."
                                                description="이 아티스트의 첫 리뷰를 남겨 주세요."
                                                actionLabel={user ? '리뷰 쓰기' : '로그인하고 리뷰 쓰기'}
                                                // 별점을 막 저장해 내 평가를 다시 받는 동안에는 새 평가로 열지 않음
                                                onAction={() => { if (!reviews.myReviewPending) reviews.openDialog() }}
                                            />
                                        </section>
                                    )}

                                    <ArtistLists lists={lists} />
                                </div>
                            )}

                            {/* 좁은 화면에서는 홈 탭 맨 끝. 넓은 화면은 사이드에 같은 목록 */}
                            {home && <SimilarArtists similar={similar} idBase="similar-bottom" className="max-lg:order-2 lg:hidden" />}
                        </div>
                    </>
                )}

            </div>

            {reviews.dialogElement}
        </div>
    )
}

// 아티스트가 바뀌면 이전 아티스트의 곡이 잠깐 보이지 않도록 상태를 새로 시작한다.
export default function ArtistPage() {
    const { artistName } = useParams()
    const [searchParams] = useSearchParams()
    // 곡 상세에서 넘어올 때 iTunes 아티스트 ID를 함께 받아 같은 이름의 다른 아티스트와 구분한다.
    const rawId = searchParams.get('id')
    const artistId = rawId && /^\d+$/.test(rawId) ? rawId : null
    return <ArtistContent key={`${artistName}:${artistId ?? ''}`} artistName={artistName} artistId={artistId} />
}
