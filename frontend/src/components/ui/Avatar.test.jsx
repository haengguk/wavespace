import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Avatar from './Avatar'

vi.mock('../../utils/media', () => ({
    mediaEnabled: true,
    mediaUrl: (path) => (path ? `https://media.test/${path}` : null),
}))

describe('Avatar', () => {
    it('사진 경로가 있으면 실루엣 위에 사진을 겹쳐 그림', () => {
        const { container } = render(<Avatar name="파도" path="avatars/1/a.jpg" size={40} />)

        const image = container.querySelector('img')
        expect(image).toHaveAttribute('src', 'https://media.test/avatars/1/a.jpg')
        expect(image).toHaveAttribute('alt', '')
        expect(image).toHaveAttribute('loading', 'lazy')
        expect(image).toHaveAttribute('width', '40')
        expect(container.querySelector('svg')).not.toBeNull()
    })

    it('사진을 불러오지 못하면 기본 실루엣만 남김', () => {
        const { container } = render(<Avatar name="wave" path="avatars/1/broken.jpg" />)

        fireEvent.error(container.querySelector('img'))

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).not.toBeNull()
    })

    it('사진 경로가 없으면 이름 글자 대신 기본 실루엣을 그림', () => {
        const { container } = render(<Avatar name="wave" />)

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('svg')).not.toBeNull()
        expect(container).not.toHaveTextContent('W')
    })
})
