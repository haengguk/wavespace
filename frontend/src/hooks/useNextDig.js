import { useEffect, useMemo, useState } from 'react'
import { fetchDigSession } from '../api/dig'
import { nextDigSongs, savePreparedDig } from '../components/dig/digResume'
import { afterFeedback } from '../components/dig/feedbackQueue'
import { logError } from '../utils/logError'

// 같은 회원의 요청은 화면을 다시 그려도 한 번만(개발 모드의 효과 두 번 실행 포함)
const inFlight = new Map()

// 방금 판단한 곡이 섞이지 않도록 남은 저장이 끝난 뒤에 고름. 고를 곡이 없거나 실패하면 빈 목록
const pickOnce = (userId) => {
    if (!inFlight.has(userId)) {
        const picking = new Promise((resolve) => { afterFeedback(resolve) })
            .then(() => fetchDigSession({}, { background: true }))
            .then((session) => {
                if (session?.status !== 'READY' || !session.cards?.length) return []
                savePreparedDig(userId, session)
                return session.cards.map((card) => card.song)
            })
            .catch((error) => {
                logError('홈에서 내 취향 디깅을 고르지 못했습니다.', error)
                return []
            })
            .finally(() => inFlight.delete(userId))
        inFlight.set(userId, picking)
    }
    return inFlight.get(userId)
}

// 이번 주 디깅을 다 들은 회원이 이어서 들을 곡들. 받아 둔 판이 없으면 내 취향 한 판을 골라 저장하고,
// 디깅 화면이 그 판을 그대로 열어 홈에 보인 커버의 곡부터 시작. enabled가 false면 아무것도 고르지 않음
export default function useNextDig(userId, enabled) {
    const stored = useMemo(() => (enabled ? nextDigSongs(userId) : null), [enabled, userId])
    const [picked, setPicked] = useState(null)
    const loading = Boolean(enabled && userId) && !stored && !picked

    useEffect(() => {
        if (!loading) return undefined
        let active = true
        pickOnce(userId).then((songs) => { if (active) setPicked(songs) })
        return () => { active = false }
    }, [loading, userId])

    return { loading, songs: (enabled && (stored ?? picked)) || [] }
}
