import { describe, expect, it } from 'vitest'
import { dedupeSongs, mergeSearchResults } from './searchResults'

const internalSong = (id, title, artist, extra = {}) => ({ id, title, artist, reviewCount: 0, ...extra })
const itunesTrack = (trackId, trackName, artistName) => ({ trackId, trackName, artistName })

describe('dedupeSongs', () => {
    it('같은 곡은 리뷰가 많은 쪽을 처음 나온 자리에 남김', () => {
        const songs = [
            { key: 'a', title: 'Thunder', artist: 'Imagine Dragons', reviewCount: 1 },
            { key: 'b', title: 'Believer', artist: 'Imagine Dragons', reviewCount: 0 },
            { key: 'c', title: 'THUNDER', artist: 'imagine dragons', reviewCount: 4 },
            { key: 'd', title: 'Thunder', artist: 'Imagine Dragons', reviewCount: 2 },
        ]

        expect(dedupeSongs(songs).map((song) => song.key)).toEqual(['c', 'b'])
    })

    it('리뷰 수가 같으면 먼저 나온 곡 유지, 제목 없는 곡은 묶지 않음', () => {
        const songs = [
            { key: 'a', title: 'Song', artist: 'Artist' },
            { key: 'b', title: 'Song', artist: 'Artist' },
            { key: 'c', title: '', artist: 'Artist' },
            { key: 'd', title: null, artist: 'Artist' },
        ]

        expect(dedupeSongs(songs).map((song) => song.key)).toEqual(['a', 'c', 'd'])
    })
})

describe('mergeSearchResults', () => {
    it('내부 곡을 앞에 두고 같은 ID·같은 곡인 iTunes 결과는 제외', () => {
        const internal = [
            internalSong(1, 'Thunder', 'Imagine Dragons', { itunesTrackId: 100, reviewCount: 3 }),
            internalSong(2, 'Believer', 'Imagine Dragons'),
        ]
        const itunes = [
            itunesTrack(100, 'Thunder (다른 표기)', 'Imagine Dragons'),
            itunesTrack(200, 'believer', 'IMAGINE DRAGONS'),
            itunesTrack(300, 'Natural', 'Imagine Dragons'),
        ]

        const result = mergeSearchResults('dragons', internal, itunes, [], [], [])

        expect(result.songs.map((song) => song.key)).toEqual(['s1', 's2', 't300'])
        expect(result.songs[0]).toMatchObject({ itunesId: '100', to: '/songs/100', reviewCount: 3 })
        // iTunes ID가 없는 내부 곡은 내부 ID로 이동
        expect(result.songs[1].to).toBe('/songs/2')
        expect(result.songs[2]).toMatchObject({ itunesId: '300', to: '/songs/300', state: { track: itunes[2] } })
    })

    it('아티스트는 앞 6곡에서 중복 없이 3명까지', () => {
        const internal = ['A', 'B', 'A', 'C', 'D', 'E', 'F'].map((artist, index) => internalSong(index + 1, `곡${index}`, artist))

        expect(mergeSearchResults('곡', internal, [], [], [], []).artists).toEqual(['A', 'B', 'C'])
    })

    it('앨범은 ID 있는 것만, 보조 줄은 아티스트·발매 연도', () => {
        const albums = [
            { collectionId: 9, collectionName: 'Evolve', artistName: 'Imagine Dragons', releaseDate: '2017-06-23T07:00:00Z' },
            { collectionName: 'ID 없음' },
            { collectionId: 10, collectionName: '연도 모름', artistName: 'Someone' },
        ]

        const result = mergeSearchResults('e', [], [], albums, ['person'], ['list'])

        expect(result.albums).toHaveLength(2)
        expect(result.albums[0]).toMatchObject({ key: 'c9', to: '/albums/9', sub: 'Imagine Dragons · 2017' })
        expect(result.albums[1].sub).toBe('Someone')
        expect(result).toMatchObject({ query: 'e', people: ['person'], lists: ['list'], error: false })
    })
})
