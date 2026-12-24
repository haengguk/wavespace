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

// 평가 요약·리뷰·내 평가를 조회할 곡 번호. 아직 저장되지 않은 곡도 같은 곡의 다른 판에 평가가 있으면 그 판의 번호
export const ratingSongIdOf = (song) => song?.ratingSongId ?? song?.id ?? null

const notFoundAsNull = (error) => {
    if (error.response?.status === 404) return null
    throw error
}

// 이미 평가한 대상이면 새로 쓰지 않고 수정으로 열도록 내 리뷰를 함께 확인. 어느 판도 저장되지 않은 곡은 리뷰도 없음
export async function loadMyStatus(option) {
    if (option.kind === 'album') {
        const { data } = await api.get(`/api/albums/${option.itunesId}/status`)
        return { myReview: data?.myReview ?? null }
    }
    const songId = option.raw?.id
        ?? (await api.get(`/api/songs/itunes/${option.itunesId}`).then((response) => ratingSongIdOf(response.data)).catch(notFoundAsNull))
    if (!songId) return { myReview: null }
    const { data } = await api.get(`/api/songs/${songId}/status`)
    return { myReview: data?.myReview ?? null }
}
