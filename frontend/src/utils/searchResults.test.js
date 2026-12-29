import { describe, expect, it } from 'vitest'
import { artistIdsByName, dedupeSongs, findLocalizedArtist, mergeSongs, needsArtistLookup, searchFailureText, toAlbums } from './searchResults'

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

describe('mergeSongs', () => {
    const keys = (result) => result.songs.map((song) => song.key)

    it('리뷰를 받은 서비스 곡은 맨 앞, 나머지는 iTunes에 나온 자리, iTunes에 없으면 맨 뒤. 같은 ID·같은 곡은 서비스 곡만 남김', () => {
        const internal = [
            internalSong(1, 'Dragons Thunder', 'Imagine Dragons', { itunesTrackId: 100, reviewCount: 3 }),
            internalSong(2, 'Believer', 'Imagine Dragons'),
            internalSong(3, 'Dragonstone', 'Ramin Djawadi'),
        ]
        const itunes = [
            itunesTrack(300, 'Natural', 'Imagine Dragons'),
            itunesTrack(100, 'Thunder (다른 표기)', 'Imagine Dragons'),
            itunesTrack(200, 'believer', 'IMAGINE DRAGONS'),
            itunesTrack(201, 'Believer', 'Imagine Dragons'),
        ]

        const result = mergeSongs('dragons', internal, itunes)

        expect(keys(result)).toEqual(['s1', 't300', 's2', 's3'])
        expect(result.songs[0]).toMatchObject({ itunesId: '100', to: '/songs/100', reviewCount: 3 })
        expect(result.songs[1]).toMatchObject({ itunesId: '300', to: '/songs/300', state: { track: itunes[0] } })
        // iTunes ID가 없는 내부 곡은 내부 ID로 이동
        expect(result.songs[2].to).toBe('/songs/2')
    })

    it('서비스 곡이 iTunes 곡을 대신하면 미리듣기 주소를 물려받고, iTunes에 없던 곡은 모르는 채로 둠', () => {
        const withPreview = (track, previewUrl) => ({ ...track, previewUrl })
        const internal = [
            internalSong(1, 'Thunder', 'Imagine Dragons', { itunesTrackId: 100, reviewCount: 3 }),
            internalSong(2, 'Believer', 'Imagine Dragons', { itunesTrackId: 299 }),
            internalSong(3, 'Dragonstone', 'Ramin Djawadi', { itunesTrackId: 400 }),
        ]
        const itunes = [
            withPreview(itunesTrack(100, 'Thunder', 'Imagine Dragons'), 'a.m4a'),
            withPreview(itunesTrack(200, 'Believer', 'Imagine Dragons'), 'b.m4a'),
            itunesTrack(300, 'Natural', 'Imagine Dragons'),
        ]

        expect(mergeSongs('thunder', internal, itunes).songs.map(({ key, previewUrl }) => [key, previewUrl]))
            .toEqual([['s1', 'a.m4a'], ['s2', 'b.m4a'], ['t300', null], ['s3', undefined]])
    })

    it('검색어가 제목의 낱말 일부이거나 참여 표기에만 있으면 리뷰가 있어도 앞에 두지 않음', () => {
        const internal = [
            internalSong(1, 'Titanium (feat. Sia)', 'David Guetta', { reviewCount: 9 }),
            internalSong(2, '삐그덕 (feat. IU)', 'Crush', { reviewCount: 4 }),
            internalSong(3, 'IU Song', 'Someone', { reviewCount: 1 }),
        ]

        expect(keys(mergeSongs('IU', internal, [itunesTrack(10, 'Lilac', 'IU')]))).toEqual(['s3', 't10', 's1', 's2'])
        // 낱말 앞부분까지만 쳐도 찾음
        expect(keys(mergeSongs('밤편', [internalSong(4, '밤편지', 'IU', { reviewCount: 2 })], [itunesTrack(11, 'Lilac', 'IU')]))).toEqual(['s4', 't11'])
    })

    it('iTunes 검색 맨 앞 곡 하나에만 표시하고, 겹쳐서 내부 곡이 남았으면 그 곡에 표시', () => {
        const itunes = [itunesTrack(100, 'Thunder (다른 표기)', 'Imagine Dragons'), itunesTrack(300, 'Natural', 'Imagine Dragons')]
        const leads = (internal, tracks) => mergeSongs('dragons', internal, tracks).songs.map((song) => [song.key, Boolean(song.lead)])

        expect(leads([], itunes)).toEqual([['t100', true], ['t300', false]])
        // 같은 iTunes ID
        expect(leads([internalSong(2, 'Believer', 'Imagine Dragons'), internalSong(1, 'Thunder', 'Imagine Dragons', { itunesTrackId: 100 })], itunes))
            .toEqual([['s1', true], ['t300', false], ['s2', false]])
        // ID는 달라도 제목·아티스트가 같음
        expect(leads([internalSong(3, 'NATURAL', 'imagine dragons', { itunesTrackId: 999 })], [itunes[1], itunes[0]]))
            .toEqual([['s3', true], ['t100', false]])
        expect(leads([internalSong(1, 'Thunder', 'Imagine Dragons')], [])).toEqual([['s1', false]])
        // 제목을 알 수 없는 곡끼리는 같은 곡으로 보지 않음
        expect(leads([internalSong(4, null, 'A')], [itunesTrack(500, null, 'A')])).toEqual([['t500', true], ['s4', false]])
    })

    it('제목과 아티스트를 함께 치면 둘 다 맞는 곡이 맨 위. 나머지는 순서 유지', () => {
        const itunes = [
            itunesTrack(1, 'Last Monday In May', 'Ward Davis'),
            itunesTrack(2, 'Lush Life', 'Zara Larsson'),
            itunesTrack(3, 'LUSH (feat. quinn_)', 'Monday Off With Bluesy'),
        ]

        expect(keys(mergeSongs('LUSH monday', [], itunes))).toEqual(['t3', 't1', 't2'])
        expect(keys(mergeSongs('bluesy - lush', [], itunes))).toEqual(['t3', 't1', 't2'])
        // 참여 아티스트로도 찾음
        expect(keys(mergeSongs('lush quinn', [], itunes))).toEqual(['t3', 't1', 't2'])
        // iTunes에 없고 서비스에만 있는 곡도 올림
        expect(keys(mergeSongs('LUSH monday', [internalSong(9, 'LUSH', 'Monday Off With Bluesy')], itunes.slice(0, 2)))).toEqual(['s9', 't1', 't2'])
        // 한 낱말이거나 둘 다 맞는 곡이 없으면 그대로
        expect(keys(mergeSongs('LUSH', [], itunes))).toEqual(['t1', 't2', 't3'])
        expect(keys(mergeSongs('LUSH sunday', [], itunes))).toEqual(['t1', 't2', 't3'])
    })

    it('맨 앞 곡에 검색어의 모든 낱말이 있으면 낱말이 아티스트에 걸친 곡을 올리지 않음', () => {
        const itunes = [itunesTrack(1, 'Love in the Dark', 'Adele'), itunesTrack(2, 'Love in Dark', 'The Someone')]

        expect(keys(mergeSongs('love in the dark', [], itunes))).toEqual(['t1', 't2'])
        // 리뷰를 받은 곡이 제목으로 맞으면 그 곡이 맨 앞
        const reviewed = [internalSong(5, 'Lush Monday', 'Someone', { reviewCount: 2 })]
        expect(keys(mergeSongs('lush monday', reviewed, [itunesTrack(3, 'LUSH', 'Monday Off With Bluesy')]))).toEqual(['s5', 't3'])
    })

    it('아티스트는 앞 6곡에서 중복 없이 3명까지', () => {
        const internal = ['A', 'B', 'A', 'C', 'D', 'E', 'F'].map((artist, index) => internalSong(index + 1, `곡${index}`, artist))

        expect(mergeSongs('곡', internal, []).artists).toEqual(['A', 'B', 'C'])
    })
})

describe('toAlbums', () => {
    it('ID 있는 것만, 보조 줄은 아티스트·발매 연도', () => {
        const albums = toAlbums([
            { collectionId: 9, collectionName: 'Evolve', artistName: 'Imagine Dragons', releaseDate: '2017-06-23T07:00:00Z' },
            { collectionName: 'ID 없음' },
            { collectionId: 10, collectionName: '연도 모름', artistName: 'Someone' },
        ])

        expect(albums).toHaveLength(2)
        expect(albums[0]).toMatchObject({ key: 'c9', to: '/albums/9', sub: 'Imagine Dragons · 2017' })
        expect(albums[1].sub).toBe('Someone')
    })
})

describe('findLocalizedArtist', () => {
    const track = (artistName, artistId) => ({ artistName, artistId })
    const BEENZINO = { name: 'Beenzino', itunesArtistId: 1 }

    it('한글·한자·가나가 든 검색어만 찾음', () => {
        expect(['빈지노', '宇多田ヒカル', 'ヨルシカ', '10cm 폰서트'].map(needsArtistLookup)).toEqual([true, true, true, true])
        expect(['Beenzino', '10cm', ''].map(needsArtistLookup)).toEqual([false, false, false])
    })

    it('첫 번째 아티스트가 앞쪽 곡에 둘 이상 나오면 같은 사람. 함께 낸 곡도 셈', () => {
        expect(findLocalizedArtist('빈지노', [BEENZINO, { name: 'Jazzyfact', itunesArtistId: 2 }],
            [track('Beenzino', 1), track('Primary', 3), track('Beenzino', 1), track('Urban Zakapa', 4)])).toEqual(BEENZINO)
        expect(findLocalizedArtist('오혁', [{ name: 'OHHYUK', itunesArtistId: 5 }],
            [track('IU', 6), track('Primary & OHHYUK', 7), track('HYUKOH', 8), track('OHHYUK', 5)])).toEqual({ name: 'OHHYUK', itunesArtistId: 5 })
    })

    it('이름 표기가 달라도 ID가 같으면 같은 사람으로 보고 곡에 적힌 이름을 씀', () => {
        const songs = Array.from({ length: 6 }, () => track("Sister's Barbershop", 9))
        expect(findLocalizedArtist('언니네 이발관', [{ name: '언니네 이발관', itunesArtistId: 9 }], songs))
            .toEqual({ name: "Sister's Barbershop", itunesArtistId: 9 })
    })

    it('띄어 쓴 이름은 앞쪽 곡에서 하나까지만 다른 아티스트여도 됨', () => {
        const yonezu = Array.from({ length: 5 }, () => track('Kenshi Yonezu', 13))
        const candidates = [{ name: 'Kenshi Yonezu', itunesArtistId: 13 }]
        expect(findLocalizedArtist('요네즈 켄시', candidates, [...yonezu, track('DAOKO×米津玄師', 14)])?.name).toBe('Kenshi Yonezu')
        expect(findLocalizedArtist('요네즈 켄시', candidates, [track('DAOKO', 15), track('DAOKO×米津玄師', 14), ...yonezu])).toBeNull()
    })

    it('제목으로 찾은 검색어에는 엉뚱한 아티스트를 올리지 않음', () => {
        expect(findLocalizedArtist('밤편지', [{ name: '밤편지레이블', itunesArtistId: 10 }], [track('IU', 6), track('IU', 6)])).toBeNull()
        // 이름과 제목을 함께 적은 검색어
        expect(findLocalizedArtist('아이유 밤편지', [{ name: 'IU', itunesArtistId: 6 }],
            [track('IU', 6), track('Dragon Stone', 11), track('Flow Music', 16), track('IU', 6), track('IU', 6), track('IU', 6)])).toBeNull()
        expect(findLocalizedArtist('빈지노', [BEENZINO], [track('DPR LIVE', 12), track('Beenzino', 1)])).toBeNull()
        expect(findLocalizedArtist('빈지노', [], [track('Beenzino', 1)])).toBeNull()
        expect(findLocalizedArtist('빈지노', [BEENZINO], [])).toBeNull()
    })
})

describe('artistIdsByName', () => {
    it('서비스 곡과 iTunes 곡 모두에서 번호를 얻고, 같은 이름은 앞쪽 곡의 번호', () => {
        const { songs } = mergeSongs('밤', [internalSong(1, '밤편지', 'IU', { itunesArtistId: 6, reviewCount: 2 })], [
            { ...itunesTrack(10, '밤하늘', 'NCT'), artistId: 7 },
            { ...itunesTrack(11, '밤바다', 'NCT'), artistId: 8 },
            itunesTrack(12, '밤길', '번호 없음'),
        ])

        expect([...artistIdsByName(songs)]).toEqual([['IU', 6], ['NCT', 7]])
    })
})

describe('searchFailureText', () => {
    it.each([
        ['곡을 불러오지 못했습니다.', { songs: [], songsError: true, albumsError: false }],
        ['일부 곡을 불러오지 못했습니다.', { songs: [{}], songsError: true, albumsError: false }],
        ['곡과 앨범을 불러오지 못했습니다.', { songs: [], songsError: true, albumsError: true }],
        ['앨범을 불러오지 못했습니다.', { songs: [{}], songsError: false, albumsError: true }],
        ['', { songs: [{}], songsError: false, albumsError: false }],
    ])('빠진 묶음만 알림: %s', (text, result) => {
        expect(searchFailureText(result)).toBe(text)
    })
})
