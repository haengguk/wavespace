// 추천 사용자 사유 한 줄. 취향 일치 → 겹치는 장르 → 소개글 → 기본 문구 순
export function suggestionReason(person) {
    if (person.matchPercent !== null && person.matchPercent !== undefined) {
        return `취향 일치 ${person.matchPercent}%`
    }
    const genres = person.overlappingGenres || []
    if (genres.length > 0) return `겹치는 장르 ${genres.join(', ')}`
    return person.bio || '최근 활동이 있는 사용자'
}
