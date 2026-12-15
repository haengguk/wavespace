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

    it('Fanart.tv 사진은 작은 원이면 200px 미리보기 한 장, 큰 원이면 미리보기 위에 원본을 겹침', () => {
        const url = 'https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg'
        const preview = 'https://assets.fanart.tv/preview/music/m/artistthumb/a.jpg'
        const sources = (root) => [...root.querySelectorAll('img')].map((img) => img.getAttribute('src'))
        const { container } = render(
            <SubjectArt shape="round" name="Radiohead" photo={{ source: 'FANART', url }} size={56} />)

        expect(sources(container)).toEqual([preview])
        expect(container.firstChild).toHaveAttribute('title', '이미지: fanart.tv')

        const large = render(<SubjectArt shape="round" name="Radiohead" photo={{ source: 'FANART', url }} className="w-full" />)
        expect(sources(large.container)).toEqual([preview, url])
    })

    it('목록의 사진은 늦게 받고, 첫 화면 머리의 사진은 바로 받음', () => {
        const list = render(<SubjectArt shape="round" name="Radiohead" photo={photo} size={56} />)
        expect(list.container.querySelector('img')).toHaveAttribute('loading', 'lazy')

        const head = render(<SubjectArt shape="round" name="Radiohead" photo={photo} priority className="w-full" />)
        expect(head.container.querySelector('img')).toHaveAttribute('loading', 'eager')
    })

    it('큰 원은 330 폭 썸네일', () => {
        const { container } = render(<SubjectArt shape="round" name="Radiohead" photo={photo} className="w-32" />)

        expect(container.querySelector('img').getAttribute('src')).toMatch(/width=330$/)
    })
})
