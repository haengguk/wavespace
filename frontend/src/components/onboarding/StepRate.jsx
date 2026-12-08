import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import api from '../../api/axios'
import { Button, EmptyState, ErrorNotice, ReviewDialog, Skeleton, FIELD_CLASS } from '../ui'
import { logError } from '../../utils/logError'
import OnboardingRateCard from './OnboardingRateCard'
import { StepFrame } from './OnboardingLayout'

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300
// 카드 폭이 별 5칸(28px씩, 140px)보다 좁아지지 않도록 모바일은 2열 유지
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
const SAVE_ERROR = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'

const fromSong = (song) => ({
    trackId: song.itunesTrackId,
    title: song.title,
    artist: song.artist,
    album: song.album,
    imageUrl: song.imageUrl,
    releaseYear: song.releaseYear,
    genre: song.genre,
})

const fromItunes = (result) => ({
    trackId: result.trackId,
    title: result.trackName,
    artist: result.artistName,
    album: result.collectionName,
    imageUrl: result.artworkUrl100,
    releaseYear: new Date(result.releaseDate).getFullYear() || 2000,
    genre: result.primaryGenreName,
})

const toEntryMap = (reviews) => {
    const map = {}
    reviews.forEach((review) => {
        if (review.songItunesTrackId) {
            map[review.songItunesTrackId] = { reviewId: review.id, rating: review.rating, headline: review.headline, comment: review.comment }
        }
    })
    return map
}

const dedupe = (items) => {
    const seen = new Set()
    return items.filter((item) => item.trackId && !seen.has(item.trackId) && seen.add(item.trackId))
}

export default function StepRate({ me }) {
    const genreKey = (me.preferredGenres || []).join(',')
    const [entries, setEntries] = useState({})
    const [entriesState, setEntriesState] = useState('loading')
    const [popular, setPopular] = useState({ items: [], page: 0, last: true, state: 'loading', loadingMore: false })
    const [retryKey, setRetryKey] = useState(0)
    const [query, setQuery] = useState('')
    const [search, setSearch] = useState({ term: '', items: [], state: 'idle', visible: PAGE_SIZE })
    const [busy, setBusy] = useState({})
    const [errors, setErrors] = useState({})
    const [dialogItem, setDialogItem] = useState(null)
    const term = query.trim()

    useEffect(() => {
        let active = true
        api.get('/api/users/me/reviews')
            .then((response) => {
                if (!active) return
                setEntries(toEntryMap(response.data))
                setEntriesState('ready')
            })
            .catch((error) => {
                logError('내 평가를 불러오지 못했습니다.', error)
                if (active) setEntriesState('error')
            })
        return () => { active = false }
    }, [retryKey])

    useEffect(() => {
        let active = true
        const genreParam = genreKey ? `genres=${genreKey}&` : ''
        api.get(`/api/songs/popular?${genreParam}size=${PAGE_SIZE}&page=0`)
            .then((response) => {
                if (!active) return
                setPopular({ items: dedupe(response.data.content.map(fromSong)), page: 0, last: response.data.last, state: 'ready', loadingMore: false })
            })
            .catch((error) => {
                logError('추천 곡을 불러오지 못했습니다.', error)
                if (active) setPopular((prev) => ({ ...prev, state: 'error' }))
            })
        return () => { active = false }
    }, [genreKey, retryKey])

    useEffect(() => {
        if (!term) return undefined
        let active = true
        const timer = setTimeout(() => {
            setSearch({ term, items: [], state: 'loading', visible: PAGE_SIZE })
            api.get(`/api/music/search?term=${encodeURIComponent(term)}`)
                .then((response) => {
                    if (!active) return
                    setSearch({ term, items: dedupe(response.data.map(fromItunes)), state: 'ready', visible: PAGE_SIZE })
                })
                .catch((error) => {
                    logError('곡 검색에 실패했습니다.', error)
                    if (active) setSearch({ term, items: [], state: 'error', visible: PAGE_SIZE })
                })
        }, SEARCH_DEBOUNCE_MS)
        return () => {
            active = false
            clearTimeout(timer)
        }
    }, [term, retryKey])

    const retry = () => {
        setEntriesState('loading')
        setPopular((prev) => ({ ...prev, state: 'loading' }))
        if (term) setSearch((prev) => ({ ...prev, state: 'loading' }))
        setRetryKey((key) => key + 1)
    }

    const loadMorePopular = async () => {
        setPopular((prev) => ({ ...prev, loadingMore: true }))
        const nextPage = popular.page + 1
        try {
            const genreParam = genreKey ? `genres=${genreKey}&` : ''
            const response = await api.get(`/api/songs/popular?${genreParam}size=${PAGE_SIZE}&page=${nextPage}`)
            setPopular((prev) => ({
                items: dedupe([...prev.items, ...response.data.content.map(fromSong)]),
                page: nextPage,
                last: response.data.last,
                state: 'ready',
                loadingMore: false,
            }))
        } catch (error) {
            logError('추천 곡을 더 불러오지 못했습니다.', error)
            setPopular((prev) => ({ ...prev, loadingMore: false }))
        }
    }

    const setCardBusy = (trackId, value) => setBusy((prev) => ({ ...prev, [trackId]: value }))
    const setCardError = (trackId, message) => setErrors((prev) => ({ ...prev, [trackId]: message }))

    // 저장하고 오류 문구(없으면 빈 값)를 돌려준다. ReviewDialog의 제출 규칙과 같다.
    const saveRating = async (item, rating, comment, headline) => {
        const existing = entries[item.trackId]
        const body = { rating, headline: headline ?? existing?.headline ?? null, comment: comment ?? existing?.comment ?? null }
        const update = (reviewId) => api.put(`/api/reviews/${reviewId}`, body)

        try {
            let response
            if (existing?.reviewId) {
                response = await update(existing.reviewId)
            } else {
                try {
                    response = await api.post('/api/reviews', {
                        itunesTrackId: item.trackId,
                        title: item.title,
                        artist: item.artist,
                        album: item.album,
                        imageUrl: item.imageUrl,
                        releaseYear: item.releaseYear,
                        genre: item.genre,
                        rating,
                        headline,
                        comment,
                    })
                } catch (error) {
                    if (error.response?.status !== 409) throw error
                    // 이미 평가한 곡이면 내 평가 목록에서 id를 찾아 수정으로 바꾼다.
                    const mine = toEntryMap((await api.get('/api/users/me/reviews')).data)
                    if (!mine[item.trackId]) throw error
                    response = await update(mine[item.trackId].reviewId)
                }
            }
            setEntries((prev) => ({
                ...prev,
                [item.trackId]: { reviewId: response.data.id, rating: response.data.rating, headline: response.data.headline, comment: response.data.comment },
            }))
            return ''
        } catch (error) {
            logError('평가를 저장하지 못했습니다.', error)
            return error.response?.data?.message || SAVE_ERROR
        }
    }

    const handleRate = async (item, rating) => {
        setCardBusy(item.trackId, true)
        setCardError(item.trackId, '')
        const message = await saveRating(item, rating)
        setCardError(item.trackId, message)
        setCardBusy(item.trackId, false)
    }

    const handleClear = async (item) => {
        const existing = entries[item.trackId]
        if (!existing) return
        setCardBusy(item.trackId, true)
        setCardError(item.trackId, '')
        try {
            await api.delete(`/api/reviews/${existing.reviewId}`)
            setEntries((prev) => {
                const next = { ...prev }
                delete next[item.trackId]
                return next
            })
        } catch (error) {
            logError('평가를 지우지 못했습니다.', error)
            setCardError(item.trackId, error.response?.data?.message || '평가를 지우지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setCardBusy(item.trackId, false)
        }
    }

    const ratedCount = Object.values(entries).filter((entry) => entry.rating > 0).length
    const searching = term !== ''
    const searchReady = searching && search.term === term && search.state !== 'idle'
    const searchLoading = searching && (!searchReady || search.state === 'loading')
    const listState = searching ? (searchLoading ? 'loading' : search.state) : popular.state
    const allItems = searching ? search.items : popular.items
    const items = searching ? allItems.slice(0, search.visible) : allItems
    const hasMore = searching ? search.visible < allItems.length : !popular.last
    const loadingMore = !searching && popular.loadingMore

    return (
        <StepFrame
            title="첫 곡을 평가해 보세요"
            description="곡 아래 별을 눌러 바로 평가하고, 표지를 누르면 감상도 남길 수 있습니다. 인기 곡을 둘러보거나 좋아하는 곡을 검색해 보세요."
            aside={(
                <div>
                    <p aria-live="polite" className="text-title font-semibold text-mb-text">{ratedCount}곡 평가함</p>
                    <p className="mt-1 text-sm text-mb-text-2">3곡 이상 평가하면 취향에 맞는 곡을 찾기 쉬워집니다.</p>
                </div>
            )}
        >
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mb-text-2" aria-hidden="true" />
                <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="좋아하는 곡을 검색해 보세요"
                    aria-label="곡 검색"
                    className={`h-11 ${FIELD_CLASS} pl-9`}
                />
            </div>

            {entriesState === 'error' && (
                <ErrorNotice className="mt-3">이전에 남긴 평가를 불러오지 못했습니다. 이미 평가한 곡은 별이 비어 보일 수 있습니다.</ErrorNotice>
            )}

            <div className="mt-5">
                {listState === 'loading' && (
                    <div className={GRID} aria-busy="true">
                        {Array.from({ length: 10 }, (_, index) => <Skeleton key={index} height={200} borderRadius={12} />)}
                    </div>
                )}
                {listState === 'error' && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>{searching ? '곡을 검색하지 못했습니다.' : '추천 곡을 불러오지 못했습니다.'}</ErrorNotice>
                        <Button variant="ghost" className="px-3" onClick={retry}>다시 시도</Button>
                    </div>
                )}
                {listState === 'ready' && items.length === 0 && (
                    <EmptyState
                        title={searching ? `‘${term}’ 결과가 없습니다.` : '아직 둘러볼 곡이 없습니다.'}
                        description={searching ? '다른 검색어로 찾아보세요.' : '위에서 좋아하는 곡을 검색해 보세요.'}
                    />
                )}
                {listState === 'ready' && items.length > 0 && (
                    <ul className={GRID}>
                        {items.map((item) => (
                            <OnboardingRateCard
                                key={item.trackId}
                                item={item}
                                entry={entries[item.trackId]}
                                busy={Boolean(busy[item.trackId])}
                                error={errors[item.trackId]}
                                onRate={(rating) => handleRate(item, rating)}
                                onClear={() => handleClear(item)}
                                onOpenReview={() => setDialogItem(item)}
                            />
                        ))}
                    </ul>
                )}
                {listState === 'ready' && hasMore && (
                    <div className="mt-6 flex justify-center">
                        <Button
                            variant="secondary"
                            loading={loadingMore}
                            onClick={searching ? () => setSearch((prev) => ({ ...prev, visible: prev.visible + PAGE_SIZE })) : loadMorePopular}
                        >
                            더 보기
                        </Button>
                    </div>
                )}
            </div>

            {dialogItem && (
                <ReviewDialog
                    key={dialogItem.trackId}
                    title={entries[dialogItem.trackId]?.rating ? '평가 수정' : '평가 남기기'}
                    target={{
                        cover: dialogItem.imageUrl?.replace('100x100', '300x300'),
                        title: dialogItem.title,
                        sub: [dialogItem.artist, '곡', dialogItem.releaseYear].filter(Boolean).join(' · '),
                    }}
                    initialRating={entries[dialogItem.trackId]?.rating || 0}
                    initialHeadline={entries[dialogItem.trackId]?.headline || ''}
                    initialComment={entries[dialogItem.trackId]?.comment || ''}
                    submitLabel="저장"
                    onSubmit={(rating, comment, listen, headline) => saveRating(dialogItem, rating, comment, headline)}
                    onClose={() => setDialogItem(null)}
                />
            )}
        </StepFrame>
    )
}
