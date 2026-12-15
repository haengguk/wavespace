export const SONG_SORTS = [
    { key: 'popular', label: '인기순' },
    { key: 'rating', label: '평점 높은 순' },
]

export const isRated = (song) => song.reviewCount > 0

// 서버가 준 순서가 인기순. 평점 높은 순은 평균, 평가 수 순이고 평가 없는 곡은 인기순 그대로 맨 뒤
export function sortSongs(songs, sort) {
    if (sort !== 'rating') return songs
    return [...songs].sort((a, b) => Number(isRated(b)) - Number(isRated(a))
        || (isRated(a) ? b.averageRating - a.averageRating || b.reviewCount - a.reviewCount : 0))
}
