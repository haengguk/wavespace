const STATE_BY_ACTION = { SAVE: 'SAVED', SKIP: 'SKIPPED', RATE: 'RATED' }

// 받아 온 묶음의 곡 상태에 이번 판에서 내린 판단을 덮어씀. 요약은 다시 조회하지 않고 이 값으로 그림
export function weeklyItems(session, judgments) {
    const judged = new Map(judgments.map((entry) => [entry.card.song.itunesTrackId, STATE_BY_ACTION[entry.action]]))
    return (session?.items ?? []).map((item) => ({ ...item, state: judged.get(item.song.itunesTrackId) ?? item.state }))
}

export function countWeekly(items) {
    const count = (state) => items.filter((item) => item.state === state).length
    return { saved: count('SAVED'), rated: count('RATED'), unavailable: count('UNAVAILABLE') }
}
