import { describe, expect, it } from 'vitest'
import { targetPath, targetTypeLabel } from '../../utils/listenTarget'
import { arrangeItems, genreOptions, genreValueOf, itemPath, itemSub, yearLabel, yearOptions } from './listItemUtils'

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
        expect(arrangeItems([song, artist], { sort: 'order', type: 'ARTIST', genre: '', year: '' })).toEqual([artist])
    })
})

describe('리스트 장르 필터', () => {
    const item = (position, genre) => ({ ...song, itunesId: position, position, genre })
    const items = [item(1, 'Indie Rock'), item(2, 'Blues'), item(3, 'Alternative'), item(4, null), item(5, 'Blues'), item(6, 'Blues')]
    const pick = (genre) => arrangeItems(items, { sort: 'order', type: '', genre, year: '' }).map(({ position }) => position)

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
        expect(genreValueOf(genreOptions(items), '')).toBe('')
    })
})

describe('리스트 발매 연도 필터', () => {
    const items = [2000, 2018, 2024, null, 2014, 2002, 2020, 2018].map((releaseYear, index) => ({ ...song, itunesId: index, position: index, releaseYear }))
    const pick = (year) => arrangeItems(items, { sort: 'order', type: '', genre: '', year }).map(({ releaseYear }) => releaseYear)

    it('순위·리뷰처럼 2020년부터는 한 해씩, 그 앞은 연대로만 최근 순', () => {
        expect(yearOptions(items)).toEqual([
            { value: '2024', label: '2024년' },
            { value: '2020', label: '2020년' },
            { value: '2010s', label: '2010년대' },
            { value: '2000s', label: '2000년대' },
        ])
        expect(yearOptions([{ ...song, releaseYear: null }])).toEqual([])
    })

    it('연대와 한 해로 거르고, 목록에 없는 예전 주소의 연도도 그대로 거름', () => {
        expect(pick('2010s')).toEqual([2018, 2014, 2018])
        expect(pick('2024')).toEqual([2024])
        expect(pick('2018')).toEqual([2018, 2018])
        expect(yearLabel('2018')).toBe('2018년')
    })
})
