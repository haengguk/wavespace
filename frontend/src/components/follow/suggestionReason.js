// 추천 회원 사유 한 줄. 취향 일치 → 겹치는 장르 → 소개글 → 최근 평가한 곡 → 기본 문구 순
export function suggestionReason(person) {
    if (person.matchPercent !== null && person.matchPercent !== undefined) {
        return `취향 일치 ${person.matchPercent}%`
    }
    const genres = person.overlappingGenres || []
    if (genres.length > 0) return `겹치는 장르 ${genres.join(', ')}`
    if (person.bio) return person.bio
    // 서버가 최근 평가부터 내려줌
    const recentSong = person.recentSongs?.[0]?.title
    return recentSong ? `최근 평가 · ${recentSong}` : '최근 활동이 있는 회원'
}
