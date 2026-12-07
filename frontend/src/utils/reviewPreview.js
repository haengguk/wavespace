import api from '../api/axios'

// 대상별 대표 미리듣기 조회 결과. 같은 대상의 카드가 여러 화면에 나와도 한 번만 조회
const resolved = new Map()
const pending = new Map()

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
                resolved.set(target.key, item)
                return item
            })
            .finally(() => pending.delete(target.key))
        pending.set(target.key, request)
    }
    return pending.get(target.key)
}

// 이미 조회한 대상이면 결과(미리듣기 없음은 null), 아직이면 undefined
export const cachedPreview = (target) => resolved.get(target.key)
