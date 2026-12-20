import api from '../api/axios'
import { addListenLater } from '../api/listens'
import { logError } from './logError'

export const QUICK_RATING_UNDO_FAILED = '별점을 되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.'

// 방금 새로 남긴 곡·앨범 별점 지우기. 평가하면서 나중에 듣기에서 빠졌으면 먼저 다시 담음
export async function deleteQuickRating(review, type, itunesId) {
    if (review.removedFromListenLater) await addListenLater(type, itunesId)
    await api.delete(`/api/reviews/${review.id}`)
}

// 원클릭 별점 토스트의 '되돌리기'. 응답만 잃은 실패는 서버에 반영됐을 수 있어 결과와 상관없이 내 별점·집계 재조회
export async function undoQuickRating({ request, successMessage, toast, resync, logLabel }) {
    try {
        await request()
        toast(successMessage)
    } catch (error) {
        logError(logLabel, error)
        toast(QUICK_RATING_UNDO_FAILED, { tone: 'error' })
    }
    resync()
}
