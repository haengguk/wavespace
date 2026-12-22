import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Avatar from './Avatar'

vi.mock('../../utils/media', () => ({
    mediaEnabled: true,
    mediaUrl: (path) => (path ? `https://media.test/${path}` : null),
}))

describe('Avatar', () => {
    it('사진 경로가 있으면 기본 그림 위에 사진을 겹쳐 그림', () => {
        const { container } = render(<Avatar name="파도" path="avatars/1/a.jpg" size={40} />)

        const image = container.querySelector('img')
        expect(image).toHaveAttribute('src', 'https://media.test/avatars/1/a.jpg')
        expect(image).toHaveAttribute('alt', '')
        expect(image).toHaveAttribute('loading', 'lazy')
        expect(image).toHaveAttribute('width', '40')
        expect(container.querySelector('svg')).not.toBeNull()
    })

    it('사진을 불러오지 못하면 기본 그림만 남김', () => {
        const { container } = render(<Avatar name="wave" path="avatars/1/broken.jpg" />)

        fireEvent.error(container.querySelector('img'))

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).not.toBeNull()
    })

    it('사진이 없는 회원은 이름과 상관없이 같은 회색 기본 그림', () => {
        const { container } = render(<><Avatar name="wave" /><Avatar name="파도" /></>)

        expect(container.querySelectorAll('svg')).toHaveLength(2)
        expect(container.querySelector('[data-initial]')).toBeNull()
        expect(container.firstChild.style.backgroundColor).toBe('')
        expect(container.firstChild.className).toBe(container.lastChild.className)
    })

    it('운영자는 사진이 없으면 로고, 올린 사진이 있으면 그 사진', () => {
        const { container, rerender } = render(<Avatar name="wavespace" operator />)

        expect(container.querySelector('[data-operator-logo]')).not.toBeNull()
        expect(container.querySelector('img')).toBeNull()

        rerender(<Avatar name="wavespace" operator path="avatars/1/a.jpg" />)
        expect(container.querySelector('img')).toHaveAttribute('src', 'https://media.test/avatars/1/a.jpg')
    })

    it('monogram을 켜면 이름 해시 색의 첫 글자를 그리고 DOM 텍스트는 오염시키지 않음', () => {
        const { container } = render(<Avatar monogram name="wave" />)
        const root = container.firstChild

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).toBeNull()
        expect(container.querySelector('[data-initial="W"]')).not.toBeNull()
        expect(root.style.backgroundColor).toMatch(/^var\(--mb-avatar-[a-z]+\)$/)
        expect(container.textContent).toBe('')
    })

    it('monogram이라도 이름이 비어 있으면 기본 그림', () => {
        const { container } = render(<Avatar monogram name="" />)

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).not.toBeNull()
    })
})
