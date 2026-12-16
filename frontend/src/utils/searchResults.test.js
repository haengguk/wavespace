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

    it('iTunes 검색 맨 앞 곡 하나에만 표시하고, 겹쳐서 내부 곡이 남았으면 그 곡에 표시. 순서는 그대로', () => {
        const itunes = [itunesTrack(100, 'Thunder (다른 표기)', 'Imagine Dragons'), itunesTrack(300, 'Natural', 'Imagine Dragons')]
        const leads = (internal, tracks) => mergeSearchResults('dragons', internal, tracks, [], [], []).songs.map((song) => [song.key, Boolean(song.lead)])

        expect(leads([], itunes)).toEqual([['t100', true], ['t300', false]])
        // 같은 iTunes ID
        expect(leads([internalSong(2, 'Believer', 'Imagine Dragons'), internalSong(1, 'Thunder', 'Imagine Dragons', { itunesTrackId: 100 })], itunes))
            .toEqual([['s2', false], ['s1', true], ['t300', false]])
        // ID는 달라도 제목·아티스트가 같음
        expect(leads([internalSong(3, 'NATURAL', 'imagine dragons', { itunesTrackId: 999 })], [itunes[1], itunes[0]]))
            .toEqual([['s3', true], ['t100', false]])
        expect(leads([internalSong(1, 'Thunder', 'Imagine Dragons')], [])).toEqual([['s1', false]])
        // 제목을 알 수 없는 곡끼리는 같은 곡으로 보지 않음
        expect(leads([internalSong(4, null, 'A')], [itunesTrack(500, null, 'A')])).toEqual([['s4', false], ['t500', true]])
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
