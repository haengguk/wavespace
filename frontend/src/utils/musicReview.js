import api from '../api/axios'

export const yearOf = (date) => (date ? new Date(date).getFullYear() : null)

// 내부 곡과 iTunes 곡의 필드 이름이 달라 리뷰 등록 형식으로 맞춤
export const songPayload = (raw = {}) => ({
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
export async function loadMyStatus(option) {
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
