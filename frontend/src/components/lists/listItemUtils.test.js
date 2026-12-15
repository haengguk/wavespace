import { describe, expect, it } from 'vitest'
import { targetPath, targetTypeLabel } from '../../utils/listenTarget'
import { arrangeItems, genreOptions, genreValueOf, itemPath, itemSub } from './listItemUtils'

const artist = { type: 'ARTIST', itunesId: 123, title: 'Sigur Rós', artist: null, position: 2, releaseYear: null, genre: null }
const song = { type: 'SONG', itunesId: 9, title: '곡', artist: '가수', position: 1, releaseYear: 2020, genre: 'Pop' }

describe('리스트·나중에 듣기의 아티스트 항목', () => {
    it('아티스트는 이름과 ID가 든 아티스트 화면으로 연결', () => {
        expect(itemPath(artist)).toBe('/artists/Sigur%20R%C3%B3s?id=123')
        expect(targetPath(artist)).toBe('/artists/Sigur%20R%C3%B3s?id=123')
        expect(itemPath(song)).toBe('/songs/9')
    })

    it('보조 줄과 종류 표기는 아티스트로, 종류 필터로 아티스트만 고를 수 있음', () => {
        expect(itemSub(artist)).toBe('아티스트')
        expect(targetTypeLabel(artist)).toBe('아티스트')
        expect(arrangeItems([song, artist], { sort: 'order', type: 'ARTIST', genre: 'all', year: 'all' })).toEqual([artist])
    })
})

describe('리스트 장르 필터', () => {
    const item = (position, genre) => ({ ...song, itunesId: position, position, genre })
    const items = [item(1, 'Indie Rock'), item(2, 'Blues'), item(3, 'Alternative'), item(4, null), item(5, 'Blues'), item(6, 'Blues')]
    const pick = (genre) => arrangeItems(items, { sort: 'order', type: 'all', genre, year: 'all' }).map(({ position }) => position)

    it('한글 이름으로 보이고, 같은 이름이 되는 장르는 한 줄로 합침', () => {
        expect(genreOptions(items)).toEqual([
            { value: 'Blues', label: '블루스' },
            { value: 'Indie Rock', label: '얼터너티브/인디' },
        ])
    })

    it('주소의 값은 iTunes 이름 그대로이고 합쳐진 장르를 함께 거름', () => {
        expect(pick('Indie Rock')).toEqual([1, 3])
        expect(pick('Alternative')).toEqual([1, 3])
        expect(pick('Blues')).toEqual([2, 5, 6])
        expect(genreValueOf(genreOptions(items), 'Alternative')).toBe('Indie Rock')
        expect(genreValueOf(genreOptions(items), 'all')).toBe('all')
    })
})
