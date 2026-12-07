import { describe, expect, it } from 'vitest'
import { isAlbumReview, reviewSubject, reviewTargetPath } from './reviewSubject'

describe('reviewSubject', () => {
    it('곡 리뷰(평면 응답)는 iTunes ID 우선 링크와 정사각 표지', () => {
        const subject = reviewSubject({
            targetType: 'SONG',
            songId: 7,
            songItunesTrackId: 1001,
            songTitle: 'Thunder',
            songArtist: 'Imagine Dragons',
            songImageUrl: 'cover.jpg',
        })

        expect(subject).toEqual({
            kind: 'SONG',
            to: '/songs/1001',
            title: 'Thunder',
            sub: 'Imagine Dragons',
            artist: { name: 'Imagine Dragons', to: '/artists/Imagine%20Dragons' },
            cover: 'cover.jpg',
            imageShape: 'square',
            isAlbum: false,
        })
        expect(reviewSubject({ targetType: 'SONG', songId: 7 }).to).toBe('/songs/7')
        expect(reviewSubject({ targetType: 'SONG' }).to).toBeUndefined()
    })

    it('피드 항목처럼 song이 중첩된 응답도 같은 모양', () => {
        const subject = reviewSubject({ song: { id: 3, title: 'Believer', artist: 'Imagine Dragons', itunesArtistId: 358714030, imageUrl: 'b.jpg' } })

        expect(subject).toMatchObject({ kind: 'SONG', to: '/songs/3', title: 'Believer', sub: 'Imagine Dragons', cover: 'b.jpg' })
        expect(subject.artist).toEqual({ name: 'Imagine Dragons', to: '/artists/Imagine%20Dragons?id=358714030' })
    })

    it('앨범은 보조 줄에 종류 표시, ID가 없으면 링크 없음', () => {
        const review = { targetType: 'ALBUM', itunesCollectionId: 55, albumTitle: 'Evolve', albumArtist: 'Imagine Dragons', albumImageUrl: 'e.jpg' }

        expect(reviewSubject(review)).toEqual({
            kind: 'ALBUM',
            to: '/albums/55',
            title: 'Evolve',
            sub: '앨범 · Imagine Dragons',
            artist: { name: 'Imagine Dragons', to: '/artists/Imagine%20Dragons' },
            cover: 'e.jpg',
            imageShape: 'square',
            isAlbum: true,
        })
        expect(reviewSubject({ targetType: 'ALBUM', albumTitle: 'X' })).toMatchObject({ to: undefined, sub: '앨범' })
        expect(isAlbumReview(review)).toBe(true)
        expect(isAlbumReview(null)).toBe(false)
    })

    it('아티스트는 이름 경로, 표지 없이 원형', () => {
        expect(reviewSubject({ targetType: 'ARTIST', artistName: '아이유', itunesArtistId: 9 })).toEqual({
            kind: 'ARTIST',
            to: `/artists/${encodeURIComponent('아이유')}?id=9`,
            title: '아이유',
            sub: '아티스트',
            cover: undefined,
            photo: null,
            imageShape: 'round',
            isAlbum: false,
        })
        expect(reviewSubject({ targetType: 'ARTIST' }).to).toBeUndefined()
        const image = { fileName: 'IU.jpg', author: '김사진', license: 'CC BY 4.0', licenseUrl: 'https://x' }
        expect(reviewSubject({ targetType: 'ARTIST', artistName: '아이유', artistImage: image }).photo).toBe(image)
    })

    it('대상 종류가 없거나 모르는 값이면 곡으로 처리', () => {
        expect(reviewSubject({ songId: 1 }).kind).toBe('SONG')
        expect(reviewSubject({ targetType: 'CONCERT', songId: 1 }).kind).toBe('SONG')
        expect(reviewSubject(undefined)).toMatchObject({ kind: 'SONG', to: undefined })
    })

    it('리뷰 상세 대상 주소', () => {
        expect(reviewTargetPath({ type: 'SONG', itunesId: 1 })).toBe('/songs/1')
        expect(reviewTargetPath({ type: 'ALBUM', itunesId: 2 })).toBe('/albums/2')
        expect(reviewTargetPath({ type: 'ARTIST', title: 'IU', itunesId: 3 })).toBe('/artists/IU?id=3')
    })
})
