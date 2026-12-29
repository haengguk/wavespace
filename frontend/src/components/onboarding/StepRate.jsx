import { useEffect, useMemo, useState } from 'react'
import api from '../../api/axios'
import useMediaQuery from '../../hooks/useMediaQuery'
import useSongPreview from '../artist/useSongPreview'
import { Button, EmptyState, ErrorNotice, ReviewDialog, SearchInput, Skeleton } from '../ui'
import { coverAt } from '../../utils/coverUrl'
import { logError } from '../../utils/logError'
import { loadMyStatus } from '../../utils/musicReview'
import OnboardingRateCard from './OnboardingRateCard'
import useRatePreviews from './useRatePreviews'

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300
// 카드가 별 다섯 칸보다 좁아지지 않도록 휴대폰은 2열. 1024px부터는 오른쪽 작업 영역만 쓰므로 다시 3열, 1280px 4열, 1536px 5열
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
const STAR_SIZE = 28
const SMALL_STAR_SIZE = 23
// 큰 별 다섯 칸(별마다 +4px, 160px)이 2열 카드보다 넓어지는 폭. 1024px 이상은 안쪽 여백과 안쪽 스크롤바(Firefox 17px)를 빼도
// 3열 카드 170px, 4·5열 카드 171px부터라 늘 큰 별
const SMALL_STAR_QUERY = '(max-width: 367px)'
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
    previewUrl: result.previewUrl,
})

const dedupe = (items) => {
    const seen = new Set()
    return items.filter((item) => item.trackId && !seen.has(item.trackId) && seen.add(item.trackId))
}

// ratings: 스테이지와 함께 쓰는 내 평가(useMyRatings)
export default function StepRate({ me, ratings }) {
    const genreKey = (me.preferredGenres || []).join(',')
    const [popular, setPopular] = useState({ items: [], page: 0, last: true, state: 'loading', loadingMore: false, moreError: false })
    const [retryKey, setRetryKey] = useState(0)
    const [query, setQuery] = useState('')
    const [search, setSearch] = useState({ term: '', items: [], state: 'idle', visible: PAGE_SIZE })
    const [busy, setBusy] = useState({})
    const [errors, setErrors] = useState({})
    const [dialogItem, setDialogItem] = useState(null)
    const term = query.trim()
    const entryOf = (item) => ratings.find(item.trackId)
    const starSize = useMediaQuery(SMALL_STAR_QUERY) ? SMALL_STAR_SIZE : STAR_SIZE

    useEffect(() => {
        let active = true
        const genreParam = genreKey ? `genres=${genreKey}&` : ''
        api.get(`/api/songs/popular?${genreParam}size=${PAGE_SIZE}&page=0`)
            .then((response) => {
                if (!active) return
                setPopular({ items: dedupe(response.data.content.map(fromSong)), page: 0, last: response.data.last, state: 'ready', loadingMore: false, moreError: false })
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
        api.get(`/api/music/search?term=${encodeURIComponent(term)}`)
            .then((response) => {
                if (!active) return
                setSearch({ term, items: dedupe(response.data.map(fromItunes)), state: 'ready', visible: PAGE_SIZE })
            })
            .catch((error) => {
                logError('곡 검색에 실패했습니다.', error)
                if (active) setSearch({ term, items: [], state: 'error', visible: PAGE_SIZE })
            })
        return () => { active = false }
    }, [term, retryKey])

    const retry = () => {
        ratings.retry()
        setPopular((prev) => ({ ...prev, state: 'loading' }))
        if (term) setSearch((prev) => ({ ...prev, state: 'loading' }))
        setRetryKey((key) => key + 1)
    }

    const loadMorePopular = async () => {
        setPopular((prev) => ({ ...prev, loadingMore: true, moreError: false }))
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
                moreError: false,
            }))
        } catch (error) {
            logError('추천 곡을 더 불러오지 못했습니다.', error)
            setPopular((prev) => ({ ...prev, loadingMore: false, moreError: true }))
        }
    }

    const setCardBusy = (trackId, value) => setBusy((prev) => ({ ...prev, [trackId]: value }))
    const setCardError = (trackId, message) => setErrors((prev) => ({ ...prev, [trackId]: message }))

    // 저장하고 오류 문구(없으면 빈 값) 반환. ReviewDialog의 제출 규칙과 같음
    const saveRating = async (item, rating, comment, headline) => {
        const existing = entryOf(item)

        try {
            let response
            if (existing?.reviewId) {
                response = await api.put(`/api/reviews/${existing.reviewId}`, {
                    rating,
                    headline: headline ?? existing.headline ?? null,
                    comment: comment ?? existing.comment ?? null,
                })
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
                    // 이미 평가한 곡이면 수정으로 전환. 같은 곡의 다른 판에 남긴 평가일 수 있어 번호가 아니라 서버가 아는 내 평가로 찾음
                    const { myReview } = await loadMyStatus({ kind: 'song', itunesId: item.trackId })
                    if (!myReview) throw error
                    // 남겨 둔 제목과 글을 모르고 쓴 것이라, 빈칸을 지우라는 뜻으로 보지 않음
                    response = await api.put(`/api/reviews/${myReview.id}`, {
                        rating,
                        headline: headline || myReview.headline || null,
                        comment: comment || myReview.comment || null,
                    })
                }
            }
            ratings.put({
                trackId: item.trackId,
                versions: [item.trackId, response.data.songItunesTrackId].filter(Boolean),
                title: item.title,
                imageUrl: item.imageUrl,
                reviewId: response.data.id,
                rating: response.data.rating,
                headline: response.data.headline,
                comment: response.data.comment,
            })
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
        const existing = entryOf(item)
        if (!existing) return
        setCardBusy(item.trackId, true)
        setCardError(item.trackId, '')
        try {
            await api.delete(`/api/reviews/${existing.reviewId}`)
            ratings.remove(item.trackId)
        } catch (error) {
            logError('평가를 지우지 못했습니다.', error)
            setCardError(item.trackId, error.response?.data?.message || '평가를 지우지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setCardBusy(item.trackId, false)
        }
    }

    const searching = term !== ''
    const searchReady = searching && search.term === term && search.state !== 'idle'
    const searchLoading = searching && (!searchReady || search.state === 'loading')
    const listState = searching ? (searchLoading ? 'loading' : search.state) : popular.state
    const items = useMemo(
        () => (searching ? search.items.slice(0, search.visible) : popular.items),
        [searching, search.items, search.visible, popular.items],
    )
    const hasMore = searching ? search.visible < search.items.length : !popular.last
    const loadingMore = !searching && popular.loadingMore

    const previewUrls = useRatePreviews(popular.items)
    const tracks = useMemo(() => items.map((item) => ({
        itunesTrackId: item.trackId,
        title: item.title,
        artist: item.artist,
        imageUrl: item.imageUrl,
        previewUrl: item.previewUrl ?? previewUrls[item.trackId],
    })), [items, previewUrls])
    const previewOf = useSongPreview(tracks)
    const dialogEntry = dialogItem && entryOf(dialogItem)

    return (
        <>
            <SearchInput
                value={query}
                onChange={setQuery}
                debounceMs={SEARCH_DEBOUNCE_MS}
                placeholder="좋아하는 곡을 검색해 보세요"
                label="곡 검색"
                formLabel="곡 검색"
            />

            {!searching && genreKey && (
                <p className="mt-3 text-sm text-mb-text-2">고른 장르의 인기 곡부터 보여 드립니다.</p>
            )}
            {/* 마우스는 반쪽을 바로 누르므로 손가락으로 쓰는 기기에만 */}
            {(listState === 'loading' || items.length > 0) && (
                <p className={`hidden text-sm text-mb-text-2 [@media(pointer:coarse)]:block ${!searching && genreKey ? 'mt-1' : 'mt-3'}`}>
                    별을 옆으로 밀면 0.5점 단위로 고를 수 있습니다.
                </p>
            )}

            {ratings.state === 'error' && (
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
                        title={searching ? `‘${term}’ 결과가 없습니다` : '아직 둘러볼 곡이 없습니다'}
                        description={searching ? '다른 검색어로 찾아보세요.' : '위에서 좋아하는 곡을 검색해 보세요.'}
                    />
                )}
                {listState === 'ready' && items.length > 0 && (
                    <ul className={GRID}>
                        {items.map((item, index) => (
                            <OnboardingRateCard
                                key={item.trackId}
                                item={item}
                                entry={entryOf(item)}
                                preview={previewOf(tracks[index])}
                                starSize={starSize}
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
                    <div className="mt-6 flex flex-col items-center gap-2">
                        <Button
                            variant="secondary"
                            loading={loadingMore}
                            onClick={searching ? () => setSearch((prev) => ({ ...prev, visible: prev.visible + PAGE_SIZE })) : loadMorePopular}
                        >
                            더 보기
                        </Button>
                        {!searching && popular.moreError && (
                            <ErrorNotice className="text-center">추천 곡을 더 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</ErrorNotice>
                        )}
                    </div>
                )}
            </div>

            {dialogItem && (
                <ReviewDialog
                    key={dialogItem.trackId}
                    title={dialogEntry?.rating ? '평가 수정' : '평가 남기기'}
                    target={{
                        cover: coverAt(dialogItem.imageUrl, 300),
                        title: dialogItem.title,
                        sub: [dialogItem.artist, '곡', dialogItem.releaseYear].filter(Boolean).join(' · '),
                    }}
                    initialRating={dialogEntry?.rating || 0}
                    initialHeadline={dialogEntry?.headline || ''}
                    initialComment={dialogEntry?.comment || ''}
                    submitLabel="저장"
                    onSubmit={(rating, comment, listen, headline) => saveRating(dialogItem, rating, comment, headline)}
                    onClose={() => setDialogItem(null)}
                />
            )}
        </>
    )
}
