import { describe, expect, it } from 'vitest'
import { artistBannerSrc, artistBannerSrcSet, artistPhotoPreviewUrl, artistPhotoUrl, hasArtistMedia, photoCreditText } from './commons'

const FANART_THUMB = 'https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg'
const FANART_PREVIEW = 'https://assets.fanart.tv/preview/music/m/artistthumb/a.jpg'
const fanart = { source: 'FANART', url: FANART_THUMB, fileName: null }
const commons = { source: 'WIKIMEDIA', url: null, fileName: 'Live stage.jpg', author: '김사진', license: 'CC BY 4.0' }

describe('commons', () => {
    it('Fanart.tv는 큰 자리에 서버가 준 원본, 작은 자리에 200px 미리보기. 위키미디어는 파일 이름으로 만든 표준 썸네일', () => {
        expect(artistPhotoUrl(fanart)).toBe(FANART_THUMB)
        expect(artistPhotoUrl(fanart, 120)).toBe(FANART_PREVIEW)
        expect(artistPhotoUrl(commons, 120))
            .toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Live%20stage.jpg?width=120')
        // 출처 칸이 없던 응답도 파일 이름이 있으면 위키미디어로 처리
        expect(artistPhotoUrl({ fileName: 'Old.jpg' })).toMatch(/Old\.jpg\?width=330$/)
    })

    it('원본보다 먼저 보일 미리보기는 원본이 큰 Fanart.tv만', () => {
        expect(artistPhotoPreviewUrl(fanart)).toBe(FANART_PREVIEW)
        expect(artistPhotoPreviewUrl(commons)).toBeNull()
        expect(artistPhotoPreviewUrl(null)).toBeNull()
    })

    it('쓸 수 없는 값은 주소를 만들지 않음', () => {
        expect(artistPhotoUrl(null)).toBeNull()
        expect(artistPhotoUrl({ source: 'FANART', url: 'http://assets.fanart.tv/a.jpg' })).toBeNull()
        expect(artistPhotoUrl({ source: 'FANART', url: 'javascript:alert(1)' })).toBeNull()
        expect(hasArtistMedia({ source: 'WIKIMEDIA', fileName: '' })).toBe(false)
    })

    it('배경은 위키미디어만 표준 폭 세 가지 후보를 두고 Fanart.tv는 원본 한 장', () => {
        expect(artistBannerSrc(commons)).toMatch(/width=1280$/)
        expect(artistBannerSrcSet(commons).split(', ')).toEqual([
            'https://commons.wikimedia.org/wiki/Special:FilePath/Live%20stage.jpg?width=960 960w',
            'https://commons.wikimedia.org/wiki/Special:FilePath/Live%20stage.jpg?width=1280 1280w',
            'https://commons.wikimedia.org/wiki/Special:FilePath/Live%20stage.jpg?width=1920 1920w',
        ])
        expect(artistBannerSrc(fanart)).toBe(FANART_THUMB)
        expect(artistBannerSrcSet(fanart)).toBeUndefined()
    })

    it('작은 자리의 크레딧은 출처마다 다른 한 줄', () => {
        expect(photoCreditText(fanart)).toBe('이미지: fanart.tv')
        expect(photoCreditText(commons)).toBe('사진: 김사진 · CC BY 4.0 · Wikimedia Commons')
    })
})
