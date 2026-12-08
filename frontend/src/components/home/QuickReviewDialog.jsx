import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Compass, ListPlus, LoaderCircle, Search, X } from 'lucide-react'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import { useSearchResults } from '../../hooks/useSearchResults'
import { logError } from '../../utils/logError'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { CoverArt, ErrorNotice, ReviewDialog, Skeleton } from '../ui'

const CLOSE_MS = 150
const ICON_BUTTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text'
const SHORTCUT = 'flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mb-surface-2 px-3 text-title font-semibold text-mb-text hover:bg-mb-border'

const yearOf = (date) => (date ? new Date(date).getFullYear() : null)

// 내부 곡과 iTunes 곡의 필드 이름이 달라 리뷰 등록 형식으로 맞춤
const songPayload = (raw = {}) => ({
    itunesTrackId: raw.itunesTrackId || raw.trackId || null,
    title: raw.title || raw.trackName,
    artist: raw.artist || raw.artistName,
    album: raw.album || raw.collectionName,
    imageUrl: raw.imageUrl || raw.artworkUrl100,
    releaseYear: raw.releaseYear || yearOf(raw.releaseDate),
    genre: raw.genre || raw.primaryGenreName,
})

const notFoundAsNull = (error) => {
    if (error.response?.status === 404) return null
    throw error
}

// 이미 평가한 대상이면 새로 쓰지 않고 수정으로 열도록 내 리뷰를 함께 확인. 아직 저장되지 않은 곡은 리뷰도 없음
async function loadMyStatus(option) {
    if (option.kind === 'album') {
        const { data } = await api.get(`/api/albums/${option.itunesId}/status`)
        return { myReview: data?.myReview ?? null, listenCount: data?.listenCount ?? 0 }
    }
    const songId = option.raw?.id
        ?? (await api.get(`/api/songs/itunes/${option.itunesId}`).then((response) => response.data?.id).catch(notFoundAsNull))
    if (!songId) return { myReview: null, listenCount: 0 }
    const { data } = await api.get(`/api/songs/${songId}/status`)
    return { myReview: data?.myReview ?? null, listenCount: data?.listenCount ?? 0 }
}

function ResultRow({ option, busy, disabled, onPick }) {
    return (
        <li>
            <button
                type="button"
                onClick={() => onPick(option)}
                disabled={disabled}
                aria-busy={busy || undefined}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-mb-surface-2 disabled:cursor-default disabled:hover:bg-transparent"
            >
                <CoverArt src={option.cover} alt="" size={48} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-mb-text">{option.title}</span>
                    <span className="block truncate text-sm text-mb-text-2">{option.sub}</span>
                </span>
                {busy
                    ? <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-mb-text-2" aria-hidden="true" />
                    : <ChevronRight className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />}
            </button>
        </li>
    )
}

function MusicPicker({ query, onQueryChange, onPick, onClose }) {
    const dialogRef = useRef(null)
    const inputRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const closeTimerRef = useRef(null)
    const [closing, setClosing] = useState(false)
    const [busyKey, setBusyKey] = useState(null)
    const [pickError, setPickError] = useState('')
    const trimmed = query.trim()
    const { albums, songs, error, stale } = useSearchResults(query)

    useEffect(() => () => clearTimeout(closeTimerRef.current), [])

    // showModal이 첫 포커스 요소(닫기)로 포커스를 옮겨 autoFocus가 덮이므로 열린 직후 검색칸으로 직접 이동
    const mountDialog = (node) => {
        dialogRef.current = node
        if (node && !node.open) {
            node.showModal()
            inputRef.current?.focus()
        }
    }

    const requestClose = () => {
        const dialog = dialogRef.current
        if (!dialog || closeTimerRef.current) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialog.close()
            return
        }
        setClosing(true)
        closeTimerRef.current = setTimeout(() => dialog.close(), CLOSE_MS)
    }

    const options = [
        ...albums.map((album) => ({ ...album, kind: 'album', sub: ['앨범', album.sub].filter(Boolean).join(' · ') })),
        ...songs.map((song) => ({ ...song, kind: 'song', sub: ['곡', song.artist].filter(Boolean).join(' · ') })),
    ]
    const albumOptions = options.filter((option) => option.kind === 'album')
    const songOptions = options.filter((option) => option.kind === 'song')
    const found = trimmed !== '' && !stale
    const loadingEmpty = trimmed !== '' && stale && options.length === 0
    const noMatch = found && !error && options.length === 0

    const pick = async (option) => {
        if (busyKey) return
        setBusyKey(option.key)
        setPickError('')
        try {
            onPick({ ...option, ...(await loadMyStatus(option)) })
        } catch (loadError) {
            logError('Quick review status failed', loadError)
            setPickError('평가 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusyKey(null)
        }
    }

    const handleKeyDown = (event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        if (found && options.length > 0) pick(options[0])
    }

    const group = (title, rows) => rows.length > 0 && (
        <section aria-label={title}>
            <h3 className="px-4 pb-1 pt-3 text-sm font-semibold text-mb-text-2">{title}</h3>
            <ul>
                {rows.map((option) => (
                    <ResultRow
                        key={option.key}
                        option={option}
                        busy={busyKey === option.key}
                        disabled={Boolean(busyKey)}
                        onPick={pick}
                    />
                ))}
            </ul>
        </section>
    )

    return (
        <dialog
            ref={mountDialog}
            onClose={onClose}
            onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
            onClick={(event) => {
                if (event.target === dialogRef.current && pressedBackdrop.current) requestClose()
            }}
            onCancel={(event) => {
                event.preventDefault()
                requestClose()
            }}
            aria-labelledby="quick-review-title"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} mb-auto mt-[12vh] max-h-[calc(100dvh-12vh-16px)] w-[min(640px,calc(100%-32px))] overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40 max-md:m-0 max-md:h-full max-md:max-h-none max-md:w-full max-md:max-w-none max-md:rounded-none`}
        >
            <div className="flex max-h-[inherit] flex-col max-md:h-full">
                <div className="grid shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center border-b border-mb-border px-2 py-1">
                    <span />
                    <h2 id="quick-review-title" className="text-center text-lead font-semibold">평가할 곡·앨범 찾기</h2>
                    <button type="button" onClick={requestClose} aria-label="닫기" className={ICON_BUTTON}>
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="shrink-0 p-4">
                    <div className="flex h-12 items-center gap-3 rounded-lg border border-mb-input-border bg-mb-bg px-3 focus-within:border-mb-accent">
                        <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        <input
                            type="search"
                            value={query}
                            onChange={(event) => onQueryChange(event.target.value)}
                            onKeyDown={handleKeyDown}
                            aria-label="곡, 앨범 검색"
                            placeholder="곡 또는 앨범 이름"
                            autoComplete="off"
                            spellCheck={false}
                            ref={inputRef}
                            className="h-full min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus-visible:outline-none"
                        />
                    </div>
                    {!trimmed && (
                        <div className="mt-3 grid grid-cols-2 gap-3">
                            <Link to="/songs" onClick={onClose} className={SHORTCUT}>
                                <Compass className="h-4 w-4 text-mb-accent-text" aria-hidden="true" />
                                음악 둘러보기
                            </Link>
                            <Link to="/lists/new" onClick={onClose} className={SHORTCUT}>
                                <ListPlus className="h-4 w-4 text-mb-accent-text" aria-hidden="true" />
                                새 리스트 만들기
                            </Link>
                        </div>
                    )}
                </div>

                {trimmed && (
                    <div className="min-h-0 flex-1 overflow-y-auto border-t border-mb-border pb-2 md:max-h-[440px]" aria-busy={stale || undefined}>
                        {loadingEmpty && (
                            <div className="space-y-3 p-4" aria-hidden="true">
                                {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={48} borderRadius={4} />)}
                            </div>
                        )}
                        {noMatch && <p className="px-4 py-6 text-center text-mb-text-2">‘{trimmed}’와 맞는 곡이나 앨범이 없습니다</p>}
                        {found && error && <ErrorNotice className="px-4 pt-4">검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요.</ErrorNotice>}
                        <ErrorNotice className="px-4 pt-3">{pickError}</ErrorNotice>
                        <div className={stale ? 'opacity-60' : ''}>
                            {group('앨범', albumOptions)}
                            {group('곡', songOptions)}
                        </div>
                    </div>
                )}
                <div className="sr-only" role="status" aria-live="polite">
                    {!trimmed ? '' : stale ? '검색 중입니다' : noMatch ? '맞는 결과가 없습니다' : `앨범 ${albumOptions.length}개, 곡 ${songOptions.length}개`}
                </div>
            </div>
        </dialog>
    )
}

// 홈에서 바로 평가: 곡·앨범을 고르면 그 자리에서 평가 창으로 넘어감. 이미 평가했으면 수정으로 엶
export default function QuickReviewDialog({ onClose }) {
    const navigate = useNavigate()
    const toast = useToast()
    const [query, setQuery] = useState('')
    const [picked, setPicked] = useState(null)
    // 평가 창이 닫힌 뒤 띄워야 배경막 아래에 가려지지 않음
    const pendingToastRef = useRef(null)

    const handlePick = (option) => {
        if (option.kind === 'song' && !songPayload(option.raw).itunesTrackId) {
            // iTunes 번호가 없는 옛 곡은 등록 형식을 채울 수 없어 상세 화면에서 평가
            navigate(option.to)
            onClose()
            return
        }
        setPicked(option)
    }

    const submit = async (rating, comment, listen, headline) => {
        const { myReview } = picked
        const listenFields = listen ? { listenedOn: listen.listenedOn, relisten: listen.relisten } : {}
        let reviewId = myReview?.id
        try {
            if (myReview) {
                await api.put(`/api/reviews/${myReview.id}`, { rating, headline, comment })
            } else if (picked.kind === 'album') {
                reviewId = (await api.post(`/api/albums/${picked.itunesId}/reviews`, { rating, headline, comment, ...listenFields })).data?.id
            } else {
                reviewId = (await api.post('/api/reviews', { ...songPayload(picked.raw), rating, headline, comment, ...listenFields })).data?.id
            }
        } catch (error) {
            logError('Quick review submit failed', error)
            return error.response?.data?.message
                || (myReview ? '리뷰를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.' : '리뷰를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        }
        notifyReviewSaved()
        pendingToastRef.current = {
            message: myReview ? '리뷰를 수정했습니다' : listen ? '리뷰를 등록하고 들은 기록에 남겼습니다' : '리뷰를 등록했습니다',
            action: reviewId ? { label: '리뷰 보기', to: `/reviews/${reviewId}` } : undefined,
        }
        return ''
    }

    const closeAll = () => {
        if (pendingToastRef.current) {
            toast(pendingToastRef.current.message, { action: pendingToastRef.current.action })
            pendingToastRef.current = null
        }
        onClose()
    }

    if (!picked) {
        return <MusicPicker query={query} onQueryChange={setQuery} onPick={handlePick} onClose={onClose} />
    }

    const isAlbum = picked.kind === 'album'
    const artist = isAlbum ? picked.raw?.artistName : picked.artist
    const year = isAlbum ? yearOf(picked.raw?.releaseDate) : null
    return (
        <ReviewDialog
            key={picked.key}
            title={picked.myReview ? '평가 수정' : '평가 남기기'}
            target={{
                cover: picked.cover?.replace('100x100', '300x300'),
                title: picked.title,
                sub: [artist, isAlbum ? '앨범' : '곡', year].filter(Boolean).join(' · '),
            }}
            placeholder={isAlbum ? '이 앨범에 대한 생각을 남겨 주세요.' : '이 곡에 대한 생각을 남겨 주세요.'}
            initialRating={Number(picked.myReview?.rating) || 0}
            initialHeadline={picked.myReview?.headline || ''}
            initialComment={picked.myReview?.comment || ''}
            submitLabel={picked.myReview ? '저장' : '평가 등록'}
            listenOption={picked.myReview ? null : { defaultRelisten: picked.listenCount > 0 }}
            onBack={() => setPicked(null)}
            onSubmit={submit}
            onClose={closeAll}
        />
    )
}
