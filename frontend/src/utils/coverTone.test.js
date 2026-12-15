import { describe, expect, it } from 'vitest'
import {
    FALLBACK_DARK,
    FALLBACK_LIGHT,
    contrastRatio,
    coverTone,
    parseHex,
    representativeColor,
    toneSourceUrl,
} from './coverTone'

const INK = parseHex('#111111')
const WHITE = parseHex('#ffffff')

const textOf = (tone) => (tone.tone === 'light' ? INK : WHITE)

// rgba(r, g, b, a) 보조 글자를 머리 면 위에 합성한 색
const secondaryOn = (tone) => {
    const [r, g, b, a] = tone.vars['--mb-on-cover-2'].match(/[\d.]+/g).map(Number)
    const bg = parseHex(tone.cover)
    return [r, g, b].map((v, i) => v * a + bg[i] * (1 - a))
}

const pixels = (...parts) => {
    const out = []
    parts.forEach(([hex, count]) => {
        const [r, g, b] = parseHex(hex)
        for (let i = 0; i < count; i += 1) out.push(r, g, b, 255)
    })
    return Uint8ClampedArray.from(out)
}

describe('coverTone 클램핑', () => {
    it.each([
        ['노랑', '#fdc903', '#bc9a39', 'light'],
        ['장미', '#a3243a', '#79222e', 'dark'],
        ['갈색', '#8f5007', '#6d3f13', 'dark'],
        ['파랑', '#294898', '#1f356e', 'dark'],
    ])('%s 커버 %s는 원색 대신 %s 면, %s 머리', (_, input, cover, tone) => {
        const result = coverTone(parseHex(input))
        expect(result.cover).toBe(cover)
        expect(result.tone).toBe(tone)
    })

    it('밝은 머리는 검정 글자·검정 주 버튼, 어두운 머리는 흰 글자·흰 주 버튼', () => {
        expect(coverTone(parseHex('#fdc903')).vars).toMatchObject({
            '--mb-on-cover': '#111111', '--mb-head-btn': '#111111', '--mb-head-btn-ink': '#ffffff',
        })
        expect(coverTone(parseHex('#a3243a')).vars).toMatchObject({
            '--mb-on-cover': '#ffffff', '--mb-head-btn': '#ffffff', '--mb-head-btn-ink': '#111111',
        })
    })

    it.each([
        ['검정', '#050809', FALLBACK_DARK],
        ['어두운 올리브', '#161c0e', FALLBACK_DARK],
        ['흰색', '#f2e9ea', FALLBACK_LIGHT],
        ['회색', '#d6d4cf', FALLBACK_LIGHT],
        ['채도 낮은 사진', '#6a7b8c', FALLBACK_DARK],
    ])('무채색 커버(%s %s)는 색을 입히지 않고 기본 머리', (_, input, expected) => {
        expect(coverTone(parseHex(input))).toBe(expected)
    })

    it('대표색이 없으면 연회색 머리', () => {
        expect(coverTone(null)).toBe(FALLBACK_LIGHT)
        expect(FALLBACK_LIGHT.cover).toBe('#f3f4f6')
        expect(FALLBACK_DARK.cover).toBe('#18181b')
    })

    it('어떤 색이 들어와도 주 글자와 보조 글자가 머리 면 위 4.5:1 이상', () => {
        for (let r = 0; r <= 256; r += 32) {
            for (let g = 0; g <= 256; g += 32) {
                for (let b = 0; b <= 256; b += 32) {
                    const tone = coverTone([Math.min(r, 255), Math.min(g, 255), Math.min(b, 255)])
                    const bg = parseHex(tone.cover)
                    expect(contrastRatio(bg, textOf(tone))).toBeGreaterThanOrEqual(4.5)
                    expect(contrastRatio(bg, secondaryOn(tone))).toBeGreaterThanOrEqual(4.5)
                }
            }
        }
    })
})

describe('반투명 채움 위 보조 글자', () => {
    const over = (rgba, bg) => {
        const [r, g, b, a] = rgba.match(/[\d.]+/g).map(Number)
        return [r, g, b].map((v, i) => v * a + bg[i] * (1 - a))
    }

    it('검색칸처럼 머리 채움이나 올렸을 때의 진한 채움 위에 놓여도 4.5:1 이상', () => {
        for (let r = 0; r <= 256; r += 32) {
            for (let g = 0; g <= 256; g += 32) {
                for (let b = 0; b <= 256; b += 32) {
                    const tone = coverTone([Math.min(r, 255), Math.min(g, 255), Math.min(b, 255)])
                    for (const name of ['--mb-on-cover-hover', '--mb-on-cover-strong']) {
                        const fill = over(tone.vars[name], parseHex(tone.cover))
                        expect(contrastRatio(fill, over(tone.vars['--mb-on-cover-2-fill'], fill))).toBeGreaterThanOrEqual(4.5)
                        expect(contrastRatio(fill, parseHex(tone.vars['--mb-on-cover']))).toBeGreaterThanOrEqual(4.5)
                    }
                }
            }
        }
    })
})

describe('representativeColor', () => {
    it('넓게 깔린 색을 고름', () => {
        expect(coverTone(representativeColor(pixels(['#fdc903', 700], ['#294898', 300]))).cover).toBe('#bc9a39')
    })

    it('작은 색 조각보다 넓은 무채색 면을 따름', () => {
        expect(coverTone(representativeColor(pixels(['#ffffff', 900], ['#d01010', 100])))).toBe(FALLBACK_LIGHT)
        expect(coverTone(representativeColor(pixels(['#0a0a0a', 800], ['#20a040', 200])))).toBe(FALLBACK_DARK)
    })

    it('투명 픽셀만 있으면 대표색 없음', () => {
        expect(representativeColor(new Uint8ClampedArray([10, 20, 30, 0]))).toBeNull()
    })
})

describe('toneSourceUrl', () => {
    it('mzstatic은 64px 이미지로 바꿈', () => {
        expect(toneSourceUrl('https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b.jpg/100x100bb.jpg'))
            .toBe('https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b.jpg/64x64bb.jpg')
    })

    it('다른 출처 읽기를 허용하는 호스트만 받음', () => {
        expect(toneSourceUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/x.jpg')).not.toBeNull()
        expect(toneSourceUrl('https://assets.fanart.tv/fanart/music/x.jpg')).toBe('https://assets.fanart.tv/preview/music/x.jpg')
        expect(toneSourceUrl('https://media.wavespace.site/lists/1.webp')).toBeNull()
        expect(toneSourceUrl('http://is1-ssl.mzstatic.com/a/100x100bb.jpg')).toBeNull()
        expect(toneSourceUrl('not a url')).toBeNull()
        expect(toneSourceUrl(null)).toBeNull()
    })
})
