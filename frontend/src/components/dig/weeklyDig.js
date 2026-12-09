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
