const STATE_BY_ACTION = { SAVE: 'SAVED', SKIP: 'SKIPPED', RATE: 'RATED' }

// 받아 온 묶음의 곡 상태와 별점에 이번 판에서 내린 판단을 덮어씀. 요약은 다시 조회하지 않고 이 값으로 그림
export function weeklyItems(session, judgments) {
    const judged = new Map(judgments.map((entry) => [entry.card.song.itunesTrackId, entry]))
    return (session?.items ?? []).map((item) => {
        const entry = judged.get(item.song.itunesTrackId)
        if (!entry) return item
        return {
            ...item,
            state: STATE_BY_ACTION[entry.action] ?? item.state,
            rating: entry.rating ?? item.rating,
        }
    })
}

export function countWeekly(items) {
    const count = (state) => items.filter((item) => item.state === state).length
    return { saved: count('SAVED'), rated: count('RATED'), unavailable: count('UNAVAILABLE') }
}

export function weeklyCountLine(total, saved, rated) {
    if (saved > 0 && rated > 0) return `${total}곡 중 ${saved}곡을 담고 ${rated}곡을 평가했습니다.`
    if (saved > 0) return `${total}곡 중 ${saved}곡을 담았습니다.`
    if (rated > 0) return `${total}곡 중 ${rated}곡을 평가했습니다.`
    return `${total}곡 중 담거나 평가한 곡은 없습니다.`
}

// 이번 주 묶음을 이미 듣다 만 상태인지. 판단한 곡이 있으면 남은 곡 수와 [이어서 듣기]
export const weeklyResumed = (session) => (session.saved ?? 0) + (session.rated ?? 0) + (session.skipped ?? 0) > 0

// 이번 주 시작 전 제목 문장
export function weeklyReadyLine(session) {
    const judged = (session.saved ?? 0) + (session.rated ?? 0) + (session.skipped ?? 0)
    return judged > 0
        ? `이번 주 디깅 ${session.total}곡 중 ${session.total - judged}곡이 남았습니다.`
        : `이번 주 디깅 ${session.total}곡을 준비했습니다.`
}
