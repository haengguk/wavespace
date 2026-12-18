import { describe, expect, it } from 'vitest'
import { firstVideo, splitLinks, youtubeVideo } from './links'

const linksIn = (text) => splitLinks(text).filter((part) => part.href).map((part) => part.text)

describe('splitLinks', () => {
    it('주소만 링크 조각으로 나누고, 이어 붙이면 원문 그대로', () => {
        const text = '들어 보세요 https://example.com/a?b=1&c=2 정말 좋아요\nwww.naver.com 도요'
        const parts = splitLinks(text)

        expect(linksIn(text)).toEqual(['https://example.com/a?b=1&c=2', 'www.naver.com'])
        expect(parts.find((part) => part.text === 'www.naver.com').href).toBe('https://www.naver.com/')
        expect(parts.map((part) => part.text).join('')).toBe(text)
    })

    it.each([
        ['https://youtu.be/_TOu_1zVCUk를 들어 보세요', 'https://youtu.be/_TOu_1zVCUk'],
        ['(https://example.com/a)에서 봤어요', 'https://example.com/a'],
        ['여기요: https://example.com/a.', 'https://example.com/a'],
        ['좋아요 https://example.com/a!!~', 'https://example.com/a'],
        ['링크https://example.com/a', 'https://example.com/a'],
        ['https://ko.wikipedia.org/wiki/비틀즈 참고', 'https://ko.wikipedia.org/wiki/비틀즈'],
        ['https://en.wikipedia.org/wiki/Creep_(song) 참고', 'https://en.wikipedia.org/wiki/Creep_(song)'],
        ['https://example.com에서', 'https://example.com'],
    ])('%s → %s', (text, url) => {
        expect(linksIn(text)).toEqual([url])
    })

    it.each([
        '그냥 글입니다.',
        'javascript:alert(1)',
        'https://google.com@evil.example.com/login',
        'http://localhost:8080/admin',
        'https://',
        'awww.이건 주소가 아님',
        '',
        null,
    ])('링크로 만들지 않음: %s', (text) => {
        expect(linksIn(text)).toEqual([])
        expect(splitLinks(text).map((part) => part.text).join('')).toBe(text ?? '')
    })
})

describe('youtubeVideo', () => {
    it.each([
        ['https://www.youtube.com/watch?v=_TOu_1zVCUk&list=RDdB1pW4heyu0&index=3', { id: '_TOu_1zVCUk', start: 0 }],
        ['https://youtu.be/_TOu_1zVCUk?si=abc&t=92', { id: '_TOu_1zVCUk', start: 92 }],
        ['https://m.youtube.com/watch?v=_TOu_1zVCUk&t=1m32s', { id: '_TOu_1zVCUk', start: 92 }],
        ['https://music.youtube.com/watch?v=_TOu_1zVCUk', { id: '_TOu_1zVCUk', start: 0 }],
        ['https://www.youtube.com/shorts/_TOu_1zVCUk', { id: '_TOu_1zVCUk', start: 0 }],
        ['www.youtube.com/live/_TOu_1zVCUk?start=10', { id: '_TOu_1zVCUk', start: 10 }],
    ])('%s', (href, video) => {
        expect(youtubeVideo(href)).toEqual(video)
    })

    it.each([
        'https://www.youtube.com/@channel',
        'https://www.youtube.com/playlist?list=RDdB1pW4heyu0',
        'https://www.youtube.com/watch?v=짧음',
        'https://youtube.com.evil.example/watch?v=_TOu_1zVCUk',
        'https://example.com/watch?v=_TOu_1zVCUk',
    ])('영상이 아님: %s', (href) => {
        expect(youtubeVideo(href)).toBeNull()
    })

    it('글에서는 처음 나오는 영상 하나만 고름', () => {
        expect(firstVideo('https://example.com 먼저\nhttps://youtu.be/_TOu_1zVCUk 다음 https://youtu.be/aaaaaaaaaaa')).toEqual({ id: '_TOu_1zVCUk', start: 0 })
        expect(firstVideo('영상 없는 글')).toBeNull()
    })
})
