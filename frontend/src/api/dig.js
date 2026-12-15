import api from './axios'

export const DIG_SAVED_PAGE_SIZE = 24

export const fetchDigSession = (params = {}, { background = false } = {}) =>
    api.get('/api/dig/session', background ? { params, background: true } : { params }).then((response) => response.data)

export const DIG_FAMILIARITY_ITEMS = [
    { key: 'FAMILIAR', label: '친숙한 곡' },
    { key: 'NEW', label: '새로운 곡' },
]
const FAMILIARITIES = DIG_FAMILIARITY_ITEMS.map((item) => item.key)

// 주소의 직접 고르기 값. 장르나 친숙도 중 하나라도 있으면 직접 고르기이고 빠진 친숙도는 새로운 곡(서버와 같은 규칙)
export function readDigPick(searchParams) {
    const genre = searchParams.get('genre') || ''
    const familiarity = (searchParams.get('familiarity') || '').toUpperCase()
    if (!genre && !familiarity) return { genre: '', familiarity: '' }
    return { genre, familiarity: FAMILIARITIES.includes(familiarity) ? familiarity : 'NEW' }
}

// 직접 고르기 값을 세션 조회·주소 파라미터로. 내 취향이면 빈 객체
export const digPickParams = ({ genre, familiarity }) => (familiarity ? { ...(genre ? { genre } : {}), familiarity } : {})

// 이번 주 디깅 묶음. 없으면 status가 NONE이고, 만들기(POST)는 있으면 그대로 두는 멱등 요청이라 응답 모양이 같음
export const fetchWeeklyDig = () => api.get('/api/dig/weekly/current').then((response) => response.data)

export const openWeeklyDig = () => api.post('/api/dig/weekly').then((response) => response.data)

// 홈 머리용. 이번 주 묶음이 없으면 만들고(미리듣기 확인 없음) 요약을 돌려주는 멱등 요청. 후보가 모자라면 NONE
export const prepareWeeklySummary = () => api.post('/api/dig/weekly/prepare').then((response) => response.data)

export const saveDigFeedback = (itunesTrackId, body) => api.put(`/api/dig/feedback/${itunesTrackId}`, body)

export const undoDigFeedback = (itunesTrackId) => api.delete(`/api/dig/feedback/${itunesTrackId}`)

// 카드가 받은 근거를 판단 저장 요청의 출처로 옮김. 서버가 다시 확인하므로 맞지 않는 값은 저장되지 않음
export function feedbackBody(card, action) {
    const reason = card.reason || {}
    return {
        action,
        source: card.source || null,
        seedArtistId: reason.seedArtist?.itunesArtistId ?? null,
        seedKind: reason.seedKind ?? null,
        viaUserId: reason.users?.[0]?.id ?? null,
        viaListId: reason.list?.id ?? null,
    }
}

// 카드 한 장을 전역 플레이어의 재생 목록 칸으로 변환
export const toDigQueueItem = (card) => ({
    id: String(card.song.itunesTrackId),
    title: card.song.title,
    artist: card.song.artist || '',
    cover: card.song.imageUrl || null,
    previewUrl: card.previewUrl,
    to: `/songs/${card.song.itunesTrackId}`,
})
