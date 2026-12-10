import api from '../api/axios'

// 대상별 대표 미리듣기 조회 결과. 같은 대상의 카드가 여러 화면에 나와도 한 번만 조회
const resolved = new Map()
const pending = new Map()
// 오래 둘러봐도 메모리가 늘지 않도록 결과 보관 상한. 넘으면 가장 먼저 넣은 결과부터 버림
const MAX_RESOLVED = 200
// 터치 기기의 화면 진입 미리 조회는 스크롤로 한꺼번에 몰리므로 동시 요청 수 제한
const PREFETCH_CONCURRENCY = 2
const prefetchQueue = []
let prefetching = 0

const remember = (key, item) => {
    resolved.delete(key)
    resolved.set(key, item)
    if (resolved.size > MAX_RESOLVED) resolved.delete(resolved.keys().next().value)
}

// 곡은 그 곡, 앨범은 첫 재생 가능 곡, 아티스트는 인기 곡 1위. 식별자가 없으면 버튼 없음
export function previewTargetOf(review) {
    if (review?.targetType === 'ALBUM') {
        return review.itunesCollectionId ? { key: `ALBUM:${review.itunesCollectionId}`, url: `/api/music/previews/albums/${review.itunesCollectionId}` } : null
    }
    if (review?.targetType === 'ARTIST') {
        if (!review.artistName) return null
        const params = new URLSearchParams({ name: review.artistName })
        if (review.itunesArtistId) params.set('id', review.itunesArtistId)
        return { key: `ARTIST:${review.artistName}|${review.itunesArtistId ?? ''}`, url: `/api/music/previews/artists?${params}` }
    }
    const trackId = review?.song?.itunesTrackId ?? review?.songItunesTrackId
    return trackId ? { key: `SONG:${trackId}`, url: `/api/music/previews/songs/${trackId}` } : null
}

const toQueueItem = (data) => ({
    id: String(data.itunesTrackId),
    title: data.title,
    artist: data.artist || '',
    cover: data.imageUrl || null,
    previewUrl: data.previewUrl,
    to: `/songs/${data.itunesTrackId}`,
})

// 미리듣기가 없으면 null. 실패는 다음에 다시 시도하도록 캐시하지 않음
export function loadPreview(target) {
    if (resolved.has(target.key)) return Promise.resolve(resolved.get(target.key))
    if (!pending.has(target.key)) {
        const request = api.get(target.url)
            .then((response) => {
                const item = response.status === 200 && response.data?.previewUrl ? toQueueItem(response.data) : null
                remember(target.key, item)
                return item
            })
            .finally(() => pending.delete(target.key))
        pending.set(target.key, request)
    }
    return pending.get(target.key)
}

// 이미 조회한 대상이면 결과(미리듣기 없음은 null), 아직이면 undefined
export const cachedPreview = (target) => resolved.get(target.key)

const drainPrefetch = () => {
    while (prefetching < PREFETCH_CONCURRENCY && prefetchQueue.length > 0) {
        const job = prefetchQueue.shift()
        prefetching += 1
        loadPreview(job.target)
            .then(job.resolve, job.reject)
            .finally(() => {
                prefetching -= 1
                drainPrefetch()
            })
    }
}

// 대기열을 거치는 미리 조회. 누르기·포인터 올리기처럼 사용자가 고른 조회는 loadPreview로 바로 보냄.
// cancel은 아직 차례가 오지 않은 조회만 빼고, 이미 보낸 요청은 다른 단추와 공유하므로 그대로 둠
export function prefetchPreview(target) {
    if (resolved.has(target.key) || pending.has(target.key)) {
        return { promise: loadPreview(target), cancel: () => {} }
    }
    let job
    const promise = new Promise((resolve, reject) => {
        job = { target, resolve, reject }
    })
    prefetchQueue.push(job)
    drainPrefetch()
    return {
        promise,
        cancel: () => {
            const index = prefetchQueue.indexOf(job)
            if (index >= 0) prefetchQueue.splice(index, 1)
        },
    }
}
