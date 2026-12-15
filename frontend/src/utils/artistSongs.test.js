import { describe, expect, it } from 'vitest'
import { sortSongs } from './artistSongs'

const songs = [
    { title: 'A', averageRating: 0, reviewCount: 0 },
    { title: 'B', averageRating: 3.5, reviewCount: 4 },
    { title: 'C', averageRating: 4.5, reviewCount: 1 },
    { title: 'D', averageRating: 0, reviewCount: 0 },
    { title: 'E', averageRating: 4.5, reviewCount: 3 },
]
const titles = (list) => list.map((song) => song.title)

describe('sortSongs', () => {
    it('인기순은 받은 순서 그대로', () => {
        expect(titles(sortSongs(songs, 'popular'))).toEqual(['A', 'B', 'C', 'D', 'E'])
    })

    it('평점 높은 순은 평균, 평가 수 순이고 평가 없는 곡은 인기순 그대로 맨 뒤이며 원본은 그대로', () => {
        expect(titles(sortSongs(songs, 'rating'))).toEqual(['E', 'C', 'B', 'A', 'D'])
        expect(titles(songs)).toEqual(['A', 'B', 'C', 'D', 'E'])
    })
})
