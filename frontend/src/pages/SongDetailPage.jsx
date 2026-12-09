import { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react'
import { Link, useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ChevronRight, Clock, Headphones, Heart, Link2, MoreHorizontal, Play, Star, X } from 'lucide-react'
import api from '../api/axios'
import { addListenLater, createListen, listenSavedToast, removeListenLater } from '../api/listens'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { toPreviewQueue, usePlayer } from '../context/playerState'
import AlbumTracklist from '../components/song/AlbumTracklist'
import DetailHero from '../components/song/DetailHero'
import RatingPanel from '../components/song/RatingPanel'
import SongPostsCard from '../components/song/SongPostsCard'
import AddToListDialog from '../components/lists/AddToListDialog'
import ListenDialog from '../components/listens/ListenDialog'
import RelatedLists from '../components/lists/RelatedLists'
import { isCanceled, useApiData } from '../hooks/useApiData'
import {
    ActionList,
    ActionSheet,
    AppleMusicLink,
    AvatarStack,
    BackButton,
    Button,
    Card,
    CoverArt,
    EmptyState,
    ErrorNotice,
    IconSwap,
    InfoGrid,
    NowPlayingBars,
    PlayButton,
    PreviewCredit,
    RatingHistogram,
    ReviewCard,
    ReviewDialog,
    SectionHeader,
    Skeleton,
    SwapText,
    Tabs,
    RollingNumber,
    LikeIcon,
    tabPanelProps,
} from '../components/ui'
import { logError } from '../utils/logError'
import { formatRating, roundToHalf } from '../utils/rating'
import useDocumentTitle from '../hooks/useDocumentTitle'

const YouTube = lazy(() => import('react-youtube'))

const emptyStatus = { liked: false, listenLater: false, reviewed: false, myReview: null, listenCount: 0, lastListenedOn: null }
const SORT_ITEMS = [
    { key: 'latest', label: '최신순' },
    { key: 'likes', label: '인기순' },
]

// 스토어에서 내려간 곡은 Apple 자산(커버, 미리듣기, 스토어 링크)을 쓰지 않는다.
const isStoreUnavailable = (song) => Boolean(song?.catalogStatus && song.catalogStatus !== 'ACTIVE')

const mapSongData = (rawSong = {}) => withoutStoreAssets({
    ...rawSong,
    trackName: rawSong.trackName || rawSong.title || '',
    artistName: rawSong.artistName || rawSong.artist || '',
    collectionName: rawSong.collectionName || rawSong.album || '',
    artworkUrl100: rawSong.artworkUrl100 || rawSong.imageUrl || null,
    primaryGenreName: rawSong.primaryGenreName || rawSong.genre || '',
    releaseDate: rawSong.releaseDate
        ? rawSong.releaseDate
        : rawSong.releaseYear
            ? new Date(rawSong.releaseYear, 0, 1).toISOString()
            : null,
    trackId: rawSong.itunesTrackId || rawSong.trackId || rawSong.id,
    itunesTrackId: rawSong.itunesTrackId || rawSong.trackId || null,
    previewUrl: rawSong.previewUrl || null,
    storeUrl: rawSong.storeUrl || rawSong.trackViewUrl || null,
    durationMs: rawSong.durationMs || rawSong.trackTimeMillis || null,
    likeCount: rawSong.likeCount || 0,
})

function withoutStoreAssets(song) {
    return isStoreUnavailable(song)
        ? { ...song, artworkUrl100: null, imageUrl: null, previewUrl: null, storeUrl: null }
        : song
}

const formatDuration = (ms) => {
    if (!ms) return null
    const total = Math.round(ms / 1000)
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const formatYear = (dateString) => {
    if (!dateString) return null
    return new Date(dateString).getFullYear()
}

const resolveSongRecord = async (trackKey) => {
    if (!trackKey) return null

    // 404는 아직 저장되지 않은 곡이므로 null, 그 밖의 오류는 호출한 쪽에서 처리한다.
    try {
        const response = await api.get(`/api/songs/itunes/${trackKey}`)
        return mapSongData(response.data)
    } catch (error) {
        if (error.response?.status !== 404) throw error
    }

    try {
        const fallbackResponse = await api.get(`/api/songs/${trackKey}`)
        return mapSongData(fallbackResponse.data)
    } catch (fallbackError) {
        if (fallbackError.response?.status === 404) return null
        throw fallbackError
    }
}

const fetchRatingSummary = async (songId) => {
    const { data } = await api.get(`/api/songs/${songId}/ratings`)
    return {
        reviewCount: data.reviewCount || 0,
        averageRating: data.averageRating || 0,
        distribution: data.distribution || [],
    }
}


export default function SongDetailPage() {
    const { itunesTrackId } = useParams()
    const location = useLocation()
    const navigate = useNavigate()
    const { user } = useAuth()

    const [songInfo, setSongInfo] = useState(() =>
        location.state?.track ? mapSongData(location.state.track) : null
    )
    const [resolvedSongRecord, setResolvedSongRecord] = useState(() => ({
        trackKey: itunesTrackId,
        id: location.state?.track?.id || null,
    }))
    const resolvedSongId = resolvedSongRecord.trackKey === itunesTrackId
        ? resolvedSongRecord.id
        : null
    const [songLoading, setSongLoading] = useState(true)
    useDocumentTitle(songInfo?.trackName ? `${songInfo.trackName} · ${songInfo.artistName}` : '곡 상세')
    const [songLoadError, setSongLoadError] = useState(false)
    const [retryKey, setRetryKey] = useState(0)
    const pendingRef = useRef(false)
    const [songError, setSongError] = useState('')

    const [reviews, setReviews] = useState([])
    const [reviewsState, setReviewsState] = useState('loading')
    const [ratingSummary, setRatingSummary] = useState(null)
    const [summaryError, setSummaryError] = useState(false)
    const [actionError, setActionError] = useState(null)
    const [status, setStatus] = useState(emptyStatus)
    const [likeCount, setLikeCount] = useState(location.state?.track?.likeCount || 0)
    const [videoId, setVideoId] = useState(null)
    const [reviewSort, setReviewSort] = useState('latest')
    const [ratingFilter, setRatingFilter] = useState(null)
    const [visibleReviewCount, setVisibleReviewCount] = useState(10)
    const [dialog, setDialog] = useState(null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    const [listenDialogOpen, setListenDialogOpen] = useState(false)
    const [actionSheetOpen, setActionSheetOpen] = useState(false)
    const [copied, setCopied] = useState(false)
    const toast = useToast()
    const player = usePlayer()
    // 대화상자가 닫힌 뒤 띄울 토스트: { message, action? }
    const pendingToastRef = useRef(null)
    const [reviewActionLoadingId, setReviewActionLoadingId] = useState(null)
    const [quickRatingBusy, setQuickRatingBusy] = useState(false)
    const [quickRatingError, setQuickRatingError] = useState('')
    const copiedTimerRef = useRef(null)
    useEffect(() => () => window.clearTimeout(copiedTimerRef.current), [])
    const [searchParams, setSearchParams] = useSearchParams()
    const tab = searchParams.get('tab') === 'reviews' ? 'reviews' : 'home'
    const tabReviewCount = (!songLoading && !resolvedSongId && !songLoadError) ? 0 : (ratingSummary?.reviewCount ?? null)
    const tabItems = useMemo(() => [
        { key: 'home', label: '홈' },
        { key: 'reviews', label: tabReviewCount != null ? `리뷰 ${tabReviewCount}` : '리뷰' },
    ], [tabReviewCount])
    // 저장된 곡은 itunesCollectionId, iTunes 조회 결과는 collectionId로 온다.
    const collectionId = songInfo?.itunesCollectionId || songInfo?.collectionId || null
    const albumLink = collectionId ? `/albums/${collectionId}` : null
    const album = useApiData(albumLink ? `/api/albums/${collectionId}` : null)

    const changeTab = (key) => {
        if (key !== 'reviews') setRatingFilter(null)
        setSearchParams(key === 'reviews' ? { tab: 'reviews' } : {}, { replace: true })
    }

    // 로그인 후 이 곡으로 돌아오도록 현재 위치를 넘긴다.
    const requireLogin = () => navigate('/login', { state: { from: location } })

    const refreshSummary = async (songId) => {
        try {
            setRatingSummary(await fetchRatingSummary(songId))
            setSummaryError(false)
        } catch (error) {
            logError('Failed to fetch rating summary', error)
            setSummaryError(true)
        }
    }

    const refreshStatus = async (songId) => {
        if (!user) return
        try {
            const statusRes = await api.get(`/api/songs/${songId}/status`)
            setStatus({ ...emptyStatus, ...statusRes.data })
        } catch (error) {
            logError('Failed to fetch song status', error)
        }
    }

    const refreshReviews = async (songId) => {
        const reviewResponse = await api.get(`/api/reviews?songId=${songId}&sort=${reviewSort}`)
        setReviews(reviewResponse.data.content || reviewResponse.data)
        setReviewsState('ready')
    }

    const retryReviews = () => {
        if (!resolvedSongId) return
        setReviewsState('loading')
        refreshReviews(resolvedSongId).catch((error) => {
            logError('Failed to fetch reviews', error)
            setReviewsState('error')
        })
    }

    const guarded = (fn) => async (...args) => {
        if (pendingRef.current) return
        pendingRef.current = true
        try {
            await fn(...args)
        } finally {
            pendingRef.current = false
        }
    }

    const ensureSongId = async () => {
        if (resolvedSongId) return resolvedSongId

        const resolvedSong = await resolveSongRecord(itunesTrackId).catch(() => null)
        if (!resolvedSong?.id) return null

        setSongInfo((prev) => ({ ...(prev || {}), ...resolvedSong }))
        setResolvedSongRecord({ trackKey: itunesTrackId, id: resolvedSong.id })
        return resolvedSong.id
    }

    const userId = user?.id ?? null
    const ytArtist = songInfo?.artistName || ''
    const ytTrack = songInfo?.trackName || ''

    // 좋아요·나중에 듣기·내 평가는 곡을 먼저 그린 뒤 따로 조회. 회원이나 곡이 바뀌면 이전 값 비움
    const statusScope = `${userId ?? ''}:${itunesTrackId}`
    const [statusScopeSeen, setStatusScopeSeen] = useState(statusScope)
    const [statusLoadedFor, setStatusLoadedFor] = useState(null)
    if (statusScope !== statusScopeSeen) {
        setStatusScopeSeen(statusScope)
        setStatus(emptyStatus)
    }
    const statusKey = userId && resolvedSongId ? `${userId}:${resolvedSongId}` : null
    const statusPending = statusKey !== null && statusLoadedFor !== statusKey

    useEffect(() => {
        let active = true

        if (!itunesTrackId) {
            navigate('/songs')
            return undefined
        }

        const fetchSongDetails = async () => {
            setSongLoading(true)
            setSongError('')
            setVideoId(null)

            let dbSong
            try {
                dbSong = await resolveSongRecord(itunesTrackId)
            } catch (error) {
                logError('Failed to resolve song record', error)
                if (active) {
                    setSongLoadError(true)
                    setSongLoading(false)
                }
                return
            }

            if (!active) return
            setSongLoadError(false)

            if (!dbSong) {
                setSongError('곡 정보를 찾을 수 없습니다.')
                setSongLoading(false)
                return
            }

            setSongInfo(dbSong)
            setResolvedSongRecord({ trackKey: itunesTrackId, id: dbSong.id || null })
            setLikeCount(dbSong.likeCount || 0)
            setSongLoading(false)
        }

        fetchSongDetails()

        return () => {
            active = false
        }
    }, [itunesTrackId, navigate, retryKey])

    useEffect(() => {
        if (!statusKey) return undefined
        const controller = new AbortController()
        api.get(`/api/songs/${resolvedSongId}/status`, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setStatus({ ...emptyStatus, ...response.data })
                setStatusLoadedFor(statusKey)
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('Failed to fetch song status', error)
                setStatusLoadedFor(statusKey)
            })
        return () => controller.abort()
    }, [statusKey, resolvedSongId])

    useEffect(() => {
        if (!resolvedSongId) return undefined

        let active = true

        const loadSummary = async () => {
            try {
                const summary = await fetchRatingSummary(resolvedSongId)
                if (!active) return
                setRatingSummary(summary)
                setSummaryError(false)
            } catch (error) {
                logError('Failed to fetch rating summary', error)
                if (active) setSummaryError(true)
            }
        }

        loadSummary()

        return () => {
            active = false
        }
    }, [resolvedSongId])

    useEffect(() => {
        if (!resolvedSongId) return undefined

        let active = true

        const fetchReviews = async () => {
            setReviewsState('loading')
            try {
                const reviewResponse = await api.get(`/api/reviews?songId=${resolvedSongId}&sort=${reviewSort}`)
                if (!active) return
                setReviews(reviewResponse.data.content || reviewResponse.data)
                setReviewsState('ready')
            } catch (error) {
                logError('Failed to fetch reviews', error)
                if (active) setReviewsState('error')
            }
        }

        fetchReviews()

        return () => {
            active = false
        }
    }, [resolvedSongId, reviewSort])

    useEffect(() => {
        if (!ytArtist || !ytTrack) return undefined
        let active = true

        const fetchYoutubeVideo = async () => {
            try {
                const queryTerm = `${ytArtist} ${ytTrack} official audio`
                const res = await api.get(`/api/music/youtube-video?term=${encodeURIComponent(queryTerm)}`, { background: true })
                if (active && res.data?.videoId) {
                    setVideoId(res.data.videoId)
                }
            } catch (error) {
                logError('Failed to fetch YouTube video ID', error)
            }
        }

        fetchYoutubeVideo()

        return () => {
            active = false
        }
    }, [ytArtist, ytTrack])

    const handleToggleLike = async () => {
        if (!user) {
            requireLogin()
            return
        }

        const songId = await ensureSongId()
        if (!songId) return

        setActionError(null)
        try {
            await api.post(`/api/songs/${songId}/like`)
            setLikeCount((prev) => (status.liked ? Math.max(prev - 1, 0) : prev + 1))
            setStatus((prev) => ({ ...prev, liked: !prev.liked }))
        } catch (error) {
            logError('Like failed', error)
            setActionError({ key: 'panel', message: '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
        }
    }

    // 모달이 닫힌 뒤에 띄워야 배경막 아래에 가려지지 않음
    const showPendingToast = () => {
        if (!pendingToastRef.current) return
        toast(pendingToastRef.current.message, { action: pendingToastRef.current.action })
        pendingToastRef.current = null
    }

    // 나중에 듣기와 들은 기록은 iTunes 번호로 동작하므로 아직 저장되지 않은 곡도 쓸 수 있음
    const listenTargetId = Number(songInfo?.itunesTrackId || songInfo?.trackId || itunesTrackId)

    const handleToggleListenLater = async () => {
        if (!user) {
            requireLogin()
            return
        }

        const next = !status.listenLater
        setActionError(null)
        try {
            if (next) {
                await addListenLater('SONG', listenTargetId)
            } else {
                await removeListenLater('SONG', listenTargetId)
            }
            setStatus((prev) => ({ ...prev, listenLater: next }))
            if (next) {
                toast('나중에 듣기에 담았습니다', { action: { label: '나중에 듣기 보기', to: '/profile', state: { tab: 'listenLater' } } })
            } else {
                toast('나중에 듣기에서 뺐습니다')
            }
        } catch (error) {
            logError('Listen later failed', error)
            setActionError({ key: 'panel', message: error.response?.data?.message || '나중에 듣기에 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
        }
    }

    const openListenDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        setListenDialogOpen(true)
    }

    // 저장 직후 상태를 다시 읽어 기록 수와 나중에 듣기 해제를 반영. 저장되지 않았던 곡은 이때 만들어짐
    const handleListenSaved = async (result) => {
        pendingToastRef.current = listenSavedToast(result)
        const songId = resolvedSongId || (await ensureSongId())
        if (songId) await refreshStatus(songId)
    }

    const handleToggleReviewLike = async (reviewId) => {
        if (!user) {
            requireLogin()
            return
        }

        setActionError(null)
        try {
            await api.post(`/api/reviews/${reviewId}/like`)
            const songId = resolvedSongId || (await ensureSongId())
            if (!songId) return

            await refreshReviews(songId)
            await refreshStatus(songId)
        } catch (error) {
            logError('Review like failed', error)
            setActionError({ key: reviewId, message: '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
        }
    }

    const openReviewDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        if (status.myReview) {
            setDialog({
                mode: 'edit',
                review: status.myReview,
                allowListen: !status.myReview.comment?.trim() && status.listenCount === 0,
            })
            return
        }
        setDialog({ mode: 'create' })
    }

    const submitNewReview = async (rating, comment, listen, headline) => {
        if (status.reviewed) return '이미 리뷰를 작성하셨습니다.'
        if (!songInfo) return '곡 정보를 불러오지 못했습니다.'

        const payload = {
            ...(listen ? { listenedOn: listen.listenedOn, relisten: listen.relisten } : {}),
            itunesTrackId: songInfo.itunesTrackId || songInfo.trackId,
            title: songInfo.trackName,
            artist: songInfo.artistName,
            album: songInfo.collectionName,
            imageUrl: songInfo.artworkUrl100,
            releaseYear: formatYear(songInfo.releaseDate),
            genre: songInfo.primaryGenreName,
            rating,
            headline,
            comment,
        }

        let created
        try {
            created = (await api.post('/api/reviews', payload)).data
        } catch (error) {
            logError('Review submit failed', error)
            return error.response?.data?.message || '평가를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }

        const refreshAll = async () => {
            const songId = resolvedSongId || (await ensureSongId())
            if (songId) {
                await Promise.allSettled([refreshReviews(songId), refreshStatus(songId), refreshSummary(songId)])
            }
        }
        refreshAll()
        pendingToastRef.current = {
            message: listen ? '평가를 등록하고 들은 기록에 남겼습니다' : '평가를 등록했습니다',
            action: created?.id ? { label: '리뷰 보기', to: `/reviews/${created.id}` } : undefined,
        }
        return ''
    }

    const submitReviewEdit = async (reviewId, rating, comment, headline, listen) => {
        try {
            const response = await api.put(`/api/reviews/${reviewId}`, { rating, headline, comment })
            setReviews((prev) => prev.map((review) => (review.id === reviewId ? response.data : review)))
            setStatus((prev) => (prev.myReview?.id === reviewId ? { ...prev, myReview: response.data } : prev))
            if (listen) {
                await createListen({
                    type: 'SONG',
                    itunesId: listenTargetId,
                    listenedOn: listen.listenedOn,
                    relisten: listen.relisten,
                })
            }
        } catch (error) {
            logError('Review update failed', error)
            return error.response?.data?.message || '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }

        if (resolvedSongId) {
            Promise.allSettled([refreshStatus(resolvedSongId), refreshSummary(resolvedSongId)])
        }
        pendingToastRef.current = {
            message: listen ? '평가를 저장하고 들은 기록에 남겼습니다' : '평가를 수정했습니다',
        }
        return ''
    }

    // 히어로 별 클릭 즉시 평점 저장 후 토스트에서 리뷰 작성·수정 창으로 연결
    const handleQuickRate = async (rating) => {
        if (!user) {
            requireLogin()
            return
        }
        if (quickRatingBusy || !songInfo) return
        setQuickRatingBusy(true)
        setQuickRatingError('')
        try {
            const existing = status.myReview
            let saved
            if (existing) {
                saved = (await api.put(`/api/reviews/${existing.id}`, {
                    rating,
                    headline: existing.headline || '',
                    comment: existing.comment || '',
                })).data
                setReviews((prev) => prev.map((review) => (review.id === existing.id ? saved : review)))
                setStatus((prev) => ({ ...prev, myReview: saved }))
                const prevRating = Number(existing.rating)
                const undo = async () => {
                    try {
                        const restored = (await api.put(`/api/reviews/${existing.id}`, {
                            rating: prevRating,
                            headline: existing.headline || '',
                            comment: existing.comment || '',
                        })).data
                        setReviews((prev) => prev.map((review) => (review.id === existing.id ? restored : review)))
                        setStatus((prev) => ({ ...prev, myReview: restored }))
                        toast('이전 별점으로 되돌렸습니다')
                        if (resolvedSongId) Promise.allSettled([refreshReviews(resolvedSongId), refreshStatus(resolvedSongId), refreshSummary(resolvedSongId)])
                    } catch (undoError) {
                        logError('Quick rating undo failed', undoError)
                    }
                }
                const hasText = Boolean(existing.comment?.trim())
                toast(`${formatRating(rating)}점으로 수정했습니다`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: hasText ? '리뷰 수정' : '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: !hasText }),
                    },
                })
            } else {
                saved = (await api.post('/api/reviews', {
                    itunesTrackId: songInfo.itunesTrackId || songInfo.trackId,
                    title: songInfo.trackName,
                    artist: songInfo.artistName,
                    album: songInfo.collectionName,
                    imageUrl: songInfo.artworkUrl100,
                    releaseYear: formatYear(songInfo.releaseDate),
                    genre: songInfo.primaryGenreName,
                    rating,
                    headline: '',
                    comment: '',
                })).data
                setStatus((prev) => ({ ...prev, reviewed: true, myReview: saved }))
                const undo = async () => {
                    try {
                        await api.delete(`/api/reviews/${saved.id}`)
                        setReviews((prev) => prev.filter((review) => review.id !== saved.id))
                        setStatus((prev) => ({ ...prev, reviewed: false, myReview: null }))
                        toast('별점 기록을 되돌렸습니다')
                        const id = resolvedSongId || (await ensureSongId())
                        if (id) Promise.allSettled([refreshReviews(id), refreshStatus(id), refreshSummary(id)])
                    } catch (undoError) {
                        logError('Quick rating undo failed', undoError)
                    }
                }
                toast(`${formatRating(rating)}점으로 기록했습니다`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: true }),
                    },
                })
            }
            const songId = resolvedSongId || (await ensureSongId())
            if (songId) {
                Promise.allSettled([refreshReviews(songId), refreshStatus(songId), refreshSummary(songId)])
            }
        } catch (error) {
            logError('Quick rating failed', error)
            setQuickRatingError(error.response?.data?.message || '별점을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setQuickRatingBusy(false)
        }
    }

    const handleDeleteReview = async (reviewId) => {
        setReviewActionLoadingId(reviewId)
        setActionError(null)
        try {
            await api.delete(`/api/reviews/${reviewId}`)
            setReviews((prev) => prev.filter((review) => review.id !== reviewId))
            setStatus((prev) => ({ ...prev, reviewed: false, myReview: null }))
            toast('리뷰를 삭제했습니다')
            if (resolvedSongId) {
                await refreshSummary(resolvedSongId)
            }
        } catch (error) {
            logError('Review delete failed', error)
            setActionError({
                key: reviewId,
                message: error.response?.data?.message || '리뷰를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.',
            })
        } finally {
            setReviewActionLoadingId(null)
        }
    }

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setCopied(true)
            window.clearTimeout(copiedTimerRef.current)
            copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000)
        } catch (error) {
            logError('Copy failed', error)
            setActionError({ key: 'panel', message: '링크를 복사하지 못했습니다.' })
        }
    }

    if (!songInfo) {
        if (songLoading) {
            return (
                <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-6 md:px-6" aria-busy="true">
                    <div className="flex gap-5">
                        <Skeleton width={200} height={200} />
                        <div className="flex-1">
                            <Skeleton height={40} width="60%" />
                            <Skeleton height={20} width="30%" className="mt-2" />
                        </div>
                    </div>
                </div>
            )
        }
        if (songLoadError) {
            return (
                <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-10 md:px-6">
                    <EmptyState
                        titleAs="h1"
                        role="alert"
                        title="곡 정보를 불러오지 못했습니다"
                        description="네트워크 상태를 확인하고 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={() => { setSongLoading(true); setRetryKey((key) => key + 1) }}
                    />
                </div>
            )
        }
        return (
            <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-10 md:px-6">
                <EmptyState titleAs="h1" title={songError || '곡 정보를 찾을 수 없습니다.'} description="주소를 확인하거나 곡을 다시 검색해 주세요." actionLabel="곡 찾기" actionTo="/songs" />
            </div>
        )
    }

    const myReview = status.myReview
    const otherReviews = myReview ? reviews.filter((review) => review.id !== myReview.id) : reviews
    // 아직 리뷰가 없어 DB에 저장되지 않은 곡은 조회할 평점·리뷰가 없으므로 0건으로 확정한다.
    const isUnsavedSong = !songLoading && !resolvedSongId && !songLoadError
    const summaryFailed = summaryError || songLoadError
    const retrySummary = () => {
        if (songLoadError) {
            setSongLoading(true)
            setRetryKey((key) => key + 1)
        } else if (resolvedSongId) {
            refreshSummary(resolvedSongId)
        }
    }
    const summaryData = isUnsavedSong ? { reviewCount: 0, averageRating: 0, distribution: [] } : ratingSummary
    const listState = isUnsavedSong ? 'ready' : reviewsState
    // 저장된 곡은 itunesArtistId, iTunes 조회 결과는 artistId로 온다.
    const artistId = songInfo.itunesArtistId || songInfo.artistId
    const artistIdQuery = artistId ? `?id=${artistId}` : ''
    const artworkUrl = songInfo.artworkUrl100 ? songInfo.artworkUrl100.replace('100x100', '600x600') : null
    const popularReviews = [...reviews]
        .sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0) || (b.id || 0) - (a.id || 0))
        .slice(0, 3)

    const writeLabel = !user ? '로그인하고 평가하기' : myReview ? '내 평가 수정' : '평가하기'
    const albumTracks = album.data?.tracks || []
    const currentTrack = albumTracks.find((track) => String(track.itunesTrackId) === String(listenTargetId))
    const trackLine = songInfo.collectionName
        ? `${songInfo.collectionName}${currentTrack?.trackNumber ? `의 ${currentTrack.trackNumber}번 트랙` : ' 수록'}`
        : null
    const tracklistHeading = `${songInfo.collectionName || '앨범'} 수록곡`

    // 앨범 수록곡 응답에 미리듣기 주소가 있어 앨범 순서대로 이어 듣기. 앨범 정보가 없으면 이 곡 하나만 재생
    const previewUrl = isStoreUnavailable(songInfo) ? null : currentTrack?.previewUrl || songInfo.previewUrl || null
    const albumQueue = toPreviewQueue(albumTracks, { cover: album.data?.imageUrl })
    const ownTrackId = String(songInfo.itunesTrackId || itunesTrackId)
    const previewQueue = albumQueue.some((item) => item.id === ownTrackId)
        ? albumQueue
        : previewUrl
            ? [{ id: ownTrackId, title: songInfo.trackName, artist: songInfo.artistName, cover: songInfo.artworkUrl100, previewUrl, to: `/songs/${ownTrackId}` }]
            : []
    const previewLoaded = player.isCurrent(ownTrackId)
    const previewPlaying = previewLoaded && player.playing
    const togglePreview = () => {
        if (previewLoaded) {
            player.toggle()
            return
        }
        const index = previewQueue.findIndex((item) => item.id === ownTrackId)
        if (index >= 0) player.play(previewQueue, index)
    }
    const subline = [formatYear(songInfo.releaseDate), formatDuration(songInfo.durationMs), songInfo.primaryGenreName].filter(Boolean).join(' · ')

    const goBack = () => {
        // 외부에서 바로 들어온 경우에는 되돌아갈 기록이 없으므로 곡 목록으로 보낸다.
        if (location.key === 'default') {
            navigate('/songs')
        } else {
            navigate(-1)
        }
    }

    const openListDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        setListDialogOpen(true)
    }

    const actionItems = [
        {
            key: 'listen',
            label: status.listenCount > 0 ? `들은 날 기록 · ${status.listenCount}회` : '들은 날 기록',
            leading: <Headphones className="h-4 w-4" aria-hidden="true" />,
            onClick: openListenDialog,
            disabled: songLoadError || statusPending,
        },
        {
            key: 'listenLater',
            label: status.listenLater ? '나중에 듣기 해제' : '나중에 듣기',
            leading: <Clock className="h-4 w-4" aria-hidden="true" />,
            onClick: guarded(handleToggleListenLater),
            active: status.listenLater,
            disabled: songLoadError || statusPending,
            keepOpen: true,
        },
        { key: 'addToList', label: '리스트에 추가', onClick: openListDialog },
        // 다른 토글 항목의 체크 대신 리스트 상세와 같은 하트. 꺼져 있을 때도 빈 하트로 좋아요 항목임을 표시
        {
            key: 'like',
            label: <>좋아요 <RollingNumber value={likeCount} /></>,
            onClick: guarded(handleToggleLike),
            active: status.liked,
            disabled: isUnsavedSong || songLoadError || statusPending,
            leading: <LikeIcon icon={Heart} liked={status.liked} className="h-4 w-4" />,
            keepOpen: true,
        },
        previewUrl
            ? {
                key: 'preview',
                label: previewPlaying ? '미리듣기 일시정지' : '미리듣기',
                onClick: togglePreview,
                leading: previewPlaying
                    ? <NowPlayingBars className="text-mb-accent-text" />
                    : <Play className="h-4 w-4 fill-current" aria-hidden="true" />,
            }
            : { key: 'preview', label: '미리듣기 없음', disabled: true },
        { key: 'copy', label: <SwapText>{copied ? '복사됨' : '링크 복사'}</SwapText>, leading: <IconSwap from={Link2} to={Check} done={copied} />, onClick: copyLink },
    ]

    const reviewsError = (
        <div className="flex items-center gap-2">
            <ErrorNotice>리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
            <Button variant="ghost" size="sm" onClick={retryReviews}>다시 시도</Button>
        </div>
    )

    const renderReview = (review, id) => (
        <ReviewCard
            key={review.id}
            id={id}
            review={review}
            isOwner={Boolean(user) && user.username === review.username}
            reportable
            busy={reviewActionLoadingId === review.id}
            error={actionError?.key === review.id ? actionError.message : ''}
            onToggleLike={guarded(() => handleToggleReviewLike(review.id))}
            onEdit={() => setDialog({ mode: 'edit', review })}
            onDelete={() => handleDeleteReview(review.id)}
        />
    )

    const emptyReviews = (
        <EmptyState
            title="아직 리뷰가 없습니다"
            description="이 곡을 들었다면 첫 리뷰를 남겨 주세요."
            actionLabel={user ? '리뷰 쓰기' : '로그인하고 평가하기'}
            onAction={openReviewDialog}
        />
    )

    return (
        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-2 md:px-6 md:pb-16 md:pt-6">
            {/* 좌측은 직전 화면 뒤로가기, 우측은 앨범 바로가기 + 모바일 액션 시트(⋯)로 역할 분리 */}
            <div className="mb-2 flex items-center justify-between gap-2 md:mb-4">
                <BackButton
                    onClick={goBack}
                    label={location.state?.backLabel || (location.key === 'default' ? '음악' : '뒤로')}
                />
                <div className="flex shrink-0 items-center gap-0.5">
                    {albumLink && (
                        <Link
                            to={albumLink}
                            className="mb-more inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-sm font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                        >
                            앨범 보기
                            <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => setActionSheetOpen(true)}
                        aria-haspopup="dialog"
                        aria-label="들은 날·나중에 듣기 등 더 보기"
                        className="mb-press flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text lg:hidden"
                    >
                        <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
            </div>

            <DetailHero
                backdrop={artworkUrl}
                cover={albumLink ? (
                    <Link to={albumLink} aria-label={`${songInfo.collectionName || '앨범'} 앨범 보기`} className="shrink-0 rounded-lg">
                        <CoverArt src={artworkUrl} alt="" priority className="h-[148px] w-[148px] rounded-lg sm:h-[168px] sm:w-[168px]" />
                    </Link>
                ) : (
                    <CoverArt src={artworkUrl} alt={`${songInfo.trackName || '곡'} 커버`} priority className="h-[148px] w-[148px] rounded-lg sm:h-[168px] sm:w-[168px]" />
                )}
                info={(
                    <>
                        <p className="hidden text-sm font-semibold text-mb-text-2 sm:block">곡</p>
                        <h1 className="text-headline-sm font-bold leading-tight text-mb-text sm:mt-1 sm:text-display-lg">
                            {songInfo.trackName || '제목 정보 없음'}
                        </h1>
                        {trackLine && (
                            <p className="mt-1 text-sm text-mb-text-2 sm:text-body">
                                {albumLink ? <Link to={albumLink} className="rounded font-medium text-mb-text hover:underline">{trackLine}</Link> : trackLine}
                            </p>
                        )}
                        {songInfo.artistName && (
                            <Link
                                to={`/artists/${encodeURIComponent(songInfo.artistName)}${artistIdQuery}`}
                                className="mb-more mt-1.5 inline-flex items-center gap-1 rounded text-lead font-semibold text-mb-text transition-colors hover:text-mb-accent-text hover:underline sm:mt-2.5"
                            >
                                {songInfo.artistName}
                                <ChevronRight className="mb-more-arrow h-4 w-4 text-mb-text-2" aria-hidden="true" />
                            </Link>
                        )}
                        {subline && <p className="mt-1 text-sm text-mb-text-2 sm:mt-2">{subline}</p>}
                        {previewUrl && (
                            <div className="mt-3 flex justify-center sm:justify-start">
                                <PlayButton
                                    variant="pill"
                                    label={previewPlaying ? '일시정지' : '미리듣기'}
                                    playing={previewPlaying}
                                    loaded={previewLoaded}
                                    onClick={togglePreview}
                                    aria-label={previewPlaying ? `${songInfo.trackName} 미리듣기 일시정지` : `${songInfo.trackName} 미리듣기`}
                                />
                            </div>
                        )}
                    </>
                )}
                panel={(
                    <RatingPanel
                        summary={summaryData}
                        failed={summaryFailed}
                        onRetry={retrySummary}
                        myRating={myReview ? Number(myReview.rating) : 0}
                        writeLabel={writeLabel}
                        onWrite={openReviewDialog}
                        onShowReviews={() => changeTab('reviews')}
                        onDelete={myReview ? () => handleDeleteReview(myReview.id) : undefined}
                        deleting={Boolean(myReview && reviewActionLoadingId === myReview.id)}
                        // 내 평가를 확인하기 전에는 기존 평가를 모른 채 새로 만들 수 있어 별점·작성 단추 잠금
                        locked={statusPending}
                        onQuickRate={handleQuickRate}
                        ratingBusy={quickRatingBusy}
                        ratingError={quickRatingError}
                    >
                        <AvatarStack songId={resolvedSongId} refreshKey={summaryData?.reviewCount} className="mt-2.5 hidden sm:flex" />
                    </RatingPanel>
                )}
            />

            {isStoreUnavailable(songInfo) && (
                <p role="status" className="mt-4 rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-3 text-sm text-mb-text-2 md:mt-6">
                    이 곡은 현재 Apple Music에서 제공되지 않아 커버와 스토어 링크를 보여 주지 않습니다. 남겨 둔 리뷰는 그대로 볼 수 있습니다.
                </p>
            )}

            <Tabs
                fill="mobile"
                className="mt-4 md:mt-8"
                label="곡 상세 탭"
                idBase="song-detail"
                value={tab}
                onChange={changeTab}
                items={tabItems}
            />

            {tab === 'home' ? (
                <div key="home" {...tabPanelProps('song-detail', tab)} className="mb-tab-panel mt-5 grid grid-cols-1 gap-5 md:mt-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-4">
                    <div className="min-w-0 lg:col-start-1 lg:row-start-1">
                        <section aria-labelledby="info-heading">
                            <h2 id="info-heading" className="mb-3 text-xl font-semibold">정보</h2>
                            <Card>
                                {summaryData ? (
                                    <RatingHistogram
                                        distribution={summaryData.distribution}
                                        selectedRating={tab === 'reviews' ? ratingFilter : null}
                                        onSelectRating={(next) => {
                                            setRatingFilter(next)
                                            setVisibleReviewCount(10)
                                            if (next != null) changeTab('reviews')
                                        }}
                                    />
                                ) : summaryFailed ? (
                                    <ErrorNotice>평점 분포를 불러오지 못했습니다.</ErrorNotice>
                                ) : (
                                    <Skeleton height={124} />
                                )}
                                <InfoGrid
                                    className="mt-4"
                                    items={[
                                        { label: '앨범', value: albumLink && songInfo.collectionName ? <Link to={albumLink} className="rounded text-mb-accent-text hover:underline">{songInfo.collectionName}</Link> : songInfo.collectionName },
                                        { label: '트랙', value: currentTrack?.trackNumber ? `${currentTrack.trackNumber}번` : null },
                                        { label: '아티스트', value: songInfo.artistName },
                                        { label: '발매 연도', value: formatYear(songInfo.releaseDate) },
                                        { label: '장르', value: songInfo.primaryGenreName },
                                        { label: '재생 시간', value: formatDuration(songInfo.durationMs) },
                                        { label: '출처', value: 'iTunes' },
                                    ]}
                                />
                            </Card>
                        </section>


                        <section className="mt-5 md:mt-8">
                            <SectionHeader title="인기 리뷰" onMore={() => changeTab('reviews')} />
                            {listState === 'loading' && reviews.length === 0 && <Skeleton height={140} borderRadius={8} />}
                            {listState === 'error' && reviewsError}
                            {listState === 'ready' && popularReviews.length === 0 && emptyReviews}
                            {popularReviews.length > 0 && listState !== 'error' && (
                                <div className="grid gap-3">{popularReviews.map((review) => renderReview(review))}</div>
                            )}
                        </section>

                        <RelatedLists key={resolvedSongId || 'none'} url={resolvedSongId ? `/api/songs/${resolvedSongId}/lists?size=3` : null} heading="이 곡이 담긴 리스트" />

                        {videoId && (
                            <section className="mt-8">
                                <SectionHeader title="연결된 영상" />
                                <div className="aspect-video overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                                    <Suspense fallback={<Skeleton height="100%" borderRadius={0} />}>
                                        <YouTube
                                            videoId={videoId}
                                            className="h-full w-full"
                                            iframeClassName="h-full w-full"
                                            opts={{
                                                width: '100%',
                                                height: '100%',
                                                playerVars: { autoplay: 0, modestbranding: 1, rel: 0 },
                                            }}
                                        />
                                    </Suspense>
                                </div>
                            </section>
                        )}

                        {albumTracks.length > 0 && (
                            <AlbumTracklist tracks={albumTracks} currentTrackId={listenTargetId} cover={album.data?.imageUrl} heading={tracklistHeading} className="mt-5 md:mt-8 lg:hidden" />
                        )}
                    </div>

                    {/* 모바일은 정보·인기 리뷰를 먼저 보여주고 동작 목록은 아래에 배치(Musicboard 모바일 구조) */}
                    <aside className="lg:col-start-2 lg:row-start-1">
                        <div className="hidden lg:block">
                            <ActionList items={actionItems} />
                        </div>
                        <div className="mt-2 flex flex-col items-start">
                            <AppleMusicLink href={songInfo.storeUrl} />
                            {previewUrl && albumQueue.length === 0 && <PreviewCredit />}
                        </div>
                        <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
                        {isUnsavedSong && <p className="mt-2 text-sm text-mb-text-2">리뷰를 남기면 좋아요를 쓸 수 있습니다.</p>}
                        {actionError?.key === 'panel' && <ErrorNotice className="mt-2">{actionError.message}</ErrorNotice>}
                        {/* 모바일에서는 본문을 먼저 보이도록 페이지 맨 아래로 이동 */}
                        {albumTracks.length > 0 && (
                            <AlbumTracklist tracks={albumTracks} currentTrackId={listenTargetId} cover={album.data?.imageUrl} compact heading={tracklistHeading} className="mt-6 hidden lg:block" />
                        )}
                        <SongPostsCard songId={resolvedSongId} song={songInfo} />
                    </aside>
                </div>
            ) : (
                <div key="reviews" {...tabPanelProps('song-detail', tab)} className="mb-tab-panel mt-5 grid grid-cols-1 gap-x-6 gap-y-6 md:mt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Tabs
                                variant="segment"
                                label="리뷰 정렬"
                                value={reviewSort}
                                onChange={(next) => {
                                    setReviewSort(next)
                                    setVisibleReviewCount(10)
                                }}
                                items={SORT_ITEMS}
                            />
                            {ratingFilter != null && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setRatingFilter(null)
                                        setVisibleReviewCount(10)
                                    }}
                                    aria-label={`${formatRating(ratingFilter)}점 필터 해제`}
                                    className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-mb-accent-soft px-3 text-sm font-semibold text-mb-accent-text before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-accent-soft/80"
                                >
                                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                                    {formatRating(ratingFilter)}점만 보기
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>

                        {myReview && (ratingFilter == null || roundToHalf(Number(myReview.rating)) === ratingFilter) && (
                            <section className="mt-4">
                                <h2 className="mb-2 text-xl font-semibold">내 리뷰</h2>
                                {renderReview(myReview, 'my-review')}
                            </section>
                        )}

                        {(() => {
                            const visibleOther = ratingFilter == null
                                ? otherReviews
                                : otherReviews.filter((review) => roundToHalf(Number(review.rating)) === ratingFilter)
                            const visibleMine = myReview && (ratingFilter == null || roundToHalf(Number(myReview.rating)) === ratingFilter)
                            const shownOther = visibleOther.slice(0, visibleReviewCount)
                            const remainingReviews = visibleOther.length - shownOther.length
                            return (
                                <div className="mt-4 grid gap-3">
                                    {listState === 'loading' && reviews.length === 0 && <Skeleton height={140} borderRadius={8} />}
                                    {listState === 'error' && reviewsError}
                                    {listState === 'ready' && visibleOther.length === 0 && !visibleMine && (
                                        ratingFilter != null ? (
                                            <EmptyState
                                                title={`${formatRating(ratingFilter)}점 리뷰가 없습니다`}
                                                description="필터를 해제하면 모든 별점의 리뷰를 볼 수 있습니다."
                                                actionLabel="전체 리뷰 보기"
                                                onAction={() => {
                                                    setRatingFilter(null)
                                                    setVisibleReviewCount(10)
                                                }}
                                            />
                                        ) : emptyReviews
                                    )}
                                    {listState !== 'error' && shownOther.map((review) => renderReview(review))}
                                    {listState !== 'error' && remainingReviews > 0 && (
                                        <div className="mt-2 flex justify-center">
                                            <Button
                                                variant="secondary"
                                                onClick={() => setVisibleReviewCount((count) => count + 10)}
                                            >
                                                리뷰 더 보기 ({remainingReviews}건 남음)
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )
                        })()}
                    </div>

                    {/* 데스크톱 리뷰 탭 우측 사이드바: 별점 분포 필터와 동작 목록 유지 */}
                    <aside className="hidden space-y-6 lg:sticky lg:top-20 lg:block lg:self-start">
                        <Card>
                            <h2 className="mb-3 text-lg font-semibold">별점 분포</h2>
                            {summaryData ? (
                                <RatingHistogram
                                    distribution={summaryData.distribution}
                                    selectedRating={ratingFilter}
                                    onSelectRating={(next) => {
                                        setRatingFilter(next)
                                        setVisibleReviewCount(10)
                                    }}
                                />
                            ) : summaryFailed ? (
                                <ErrorNotice>평점 분포를 불러오지 못했습니다.</ErrorNotice>
                            ) : (
                                <Skeleton height={124} />
                            )}
                        </Card>
                        <div>
                            <ActionList items={actionItems} />
                            <div className="mt-2 flex flex-col items-start">
                                <AppleMusicLink href={songInfo.storeUrl} />
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {actionSheetOpen && (
                <ActionSheet
                    title={songInfo.trackName}
                    sub={songInfo.artistName}
                    cover={artworkUrl}
                    items={actionItems}
                    footer={(
                        <div className="flex flex-col items-start gap-1">
                            <AppleMusicLink href={songInfo.storeUrl} />
                            {isUnsavedSong && <p className="text-sm text-mb-text-2">리뷰를 남기면 좋아요를 쓸 수 있습니다.</p>}
                            {actionError?.key === 'panel' && <ErrorNotice>{actionError.message}</ErrorNotice>}
                        </div>
                    )}
                    onClose={() => setActionSheetOpen(false)}
                />
            )}

            {listDialogOpen && (
                <AddToListDialog
                    type="SONG"
                    itunesId={listenTargetId}
                    targetTitle={songInfo.trackName}
                    onClose={() => setListDialogOpen(false)}
                />
            )}

            {listenDialogOpen && (
                <ListenDialog
                    type="SONG"
                    itunesId={listenTargetId}
                    targetTitle={songInfo.trackName}
                    defaultRelisten={status.listenCount > 0 || status.reviewed}
                    onSaved={handleListenSaved}
                    onClose={() => {
                        setListenDialogOpen(false)
                        showPendingToast()
                    }}
                />
            )}

            {dialog && (
                <ReviewDialog
                    key={`${dialog.mode}-${dialog.review?.id ?? 'new'}-${dialog.allowListen ? 'listen' : 'plain'}`}
                    title={dialog.mode === 'edit' && !dialog.allowListen ? '평가 수정' : '평가 남기기'}
                    target={{
                        cover: artworkUrl,
                        title: songInfo.trackName,
                        sub: [songInfo.artistName, '곡', formatYear(songInfo.releaseDate)].filter(Boolean).join(' · '),
                    }}
                    placeholder="이 곡에 대한 생각을 남겨 주세요."
                    initialRating={Number(dialog.review?.rating) || 0}
                    initialHeadline={dialog.review?.headline || ''}
                    initialComment={dialog.review?.comment || ''}
                    submitLabel={dialog.mode === 'edit' && !dialog.allowListen ? '저장' : '평가 등록'}
                    listenOption={dialog.mode === 'edit' && !dialog.allowListen ? null : { defaultRelisten: status.listenCount > 0 }}
                    onSubmit={(rating, comment, listen, headline) => (
                        dialog.mode === 'edit'
                            ? submitReviewEdit(dialog.review.id, rating, comment, headline, listen)
                            : submitNewReview(rating, comment, listen, headline)
                    )}
                    onClose={() => {
                        setDialog(null)
                        showPendingToast()
                    }}
                />
            )}
        </div>
    )
}
