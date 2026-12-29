import { describe, expect, it } from 'vitest'
import { coverAt } from './coverUrl'

const APPLE = 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/34/2e/cb'

describe('coverAt', () => {
    it.each([300, 400, 600])('%ipx 커버는 WebP로 받음', (px) => {
        expect(coverAt(`${APPLE}/5051961073164.jpg/100x100bb.jpg`, px)).toBe(`${APPLE}/5051961073164.jpg/${px}x${px}bb.webp`)
    })

    it.each([100, 200, 450])('%ipx 커버는 첫 요청이 늦어지지 않도록 JPEG로 받음', (px) => {
        expect(coverAt(`${APPLE}/a.jpg/100x100bb.jpg`, px)).toBe(`${APPLE}/a.jpg/${px}x${px}bb.jpg`)
    })

    it('원본 파일 이름에 든 크기와 확장자는 그대로', () => {
        expect(coverAt(`${APPLE}/cover_100x100.png/100x100bb.jpg`, 600)).toBe(`${APPLE}/cover_100x100.png/600x600bb.webp`)
    })

    it('이미 바꾼 주소에서 다른 크기로 다시 바꿀 수 있음', () => {
        const large = coverAt(`${APPLE}/a.jpg/100x100bb.jpg`, 600)
        expect(coverAt(large, 600)).toBe(large)
        expect(coverAt(large, 200)).toBe(`${APPLE}/a.jpg/200x200bb.jpg`)
    })

    it('커버가 아닌 그림의 주소와 빈 값은 그대로', () => {
        const banner = 'https://media.wavespace.site/lists/1.jpg'
        expect(coverAt(banner, 300)).toBe(banner)
        expect(coverAt(null, 300)).toBeUndefined()
        expect(coverAt(undefined, 300)).toBeUndefined()
    })
})
