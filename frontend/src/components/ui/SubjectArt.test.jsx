import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SubjectArt from './SubjectArt'

const photo = { fileName: 'Radiohead live.jpg', author: '김사진', license: 'CC BY 4.0', licenseUrl: 'https://x' }

describe('SubjectArt', () => {
    it('아티스트 사진이 있으면 위키미디어 표준 썸네일과 크레딧 툴팁으로 그림', () => {
        const { container } = render(<SubjectArt shape="round" name="Radiohead" photo={photo} size={56} />)

        expect(container.querySelector('img')).toHaveAttribute(
            'src', 'https://commons.wikimedia.org/wiki/Special:FilePath/Radiohead%20live.jpg?width=120')
        expect(container.firstChild).toHaveAttribute('title', '사진: 김사진 · CC BY 4.0 · Wikimedia Commons')
    })

    it('사진이 없으면 기본 실루엣만', () => {
        const { container } = render(<SubjectArt shape="round" name="Radiohead" photo={null} size={56} />)

        expect(container.querySelector('img')).toBeNull()
        expect(container.firstChild).not.toHaveAttribute('title')
    })

    it('Fanart.tv 사진은 서버가 준 주소 그대로와 fanart.tv 크레딧', () => {
        const url = 'https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg'
        const { container } = render(
            <SubjectArt shape="round" name="Radiohead" photo={{ source: 'FANART', url }} size={56} />)

        expect(container.querySelector('img')).toHaveAttribute('src', url)
        expect(container.firstChild).toHaveAttribute('title', '이미지: fanart.tv')
    })

    it('큰 원은 330 폭 썸네일', () => {
        const { container } = render(<SubjectArt shape="round" name="Radiohead" photo={photo} className="w-32" />)

        expect(container.querySelector('img').getAttribute('src')).toMatch(/width=330$/)
    })
})
