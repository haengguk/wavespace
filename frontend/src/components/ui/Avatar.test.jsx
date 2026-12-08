import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Avatar from './Avatar'

vi.mock('../../utils/media', () => ({
    mediaEnabled: true,
    mediaUrl: (path) => (path ? `https://media.test/${path}` : null),
}))

describe('Avatar', () => {
    it('사진 경로가 있으면 모노그램 위에 사진을 겹쳐 그림', () => {
        const { container } = render(<Avatar name="파도" path="avatars/1/a.jpg" size={40} />)

        const image = container.querySelector('img')
        expect(image).toHaveAttribute('src', 'https://media.test/avatars/1/a.jpg')
        expect(image).toHaveAttribute('alt', '')
        expect(image).toHaveAttribute('loading', 'lazy')
        expect(image).toHaveAttribute('width', '40')
        expect(container.querySelector('[data-initial="파"]')).not.toBeNull()
    })

    it('사진을 불러오지 못하면 이름 모노그램만 남김', () => {
        const { container } = render(<Avatar name="wave" path="avatars/1/broken.jpg" />)

        fireEvent.error(container.querySelector('img'))

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('[data-initial="W"]')).not.toBeNull()
    })

    it('사진 경로가 없으면 이름 해시 색의 모노그램을 그리고 DOM 텍스트는 오염시키지 않음', () => {
        const { container } = render(<Avatar name="wave" />)
        const root = container.firstChild

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).toBeNull()
        expect(container.querySelector('[data-initial="W"]')).not.toBeNull()
        expect(root.style.backgroundColor).toMatch(/^var\(--mb-avatar-[a-z]+\)$/)
        expect(container.textContent).toBe('')
    })

    it('이름이 비어 있으면 기본 실루엣을 그림', () => {
        const { container } = render(<Avatar name="" />)

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).not.toBeNull()
    })
})
