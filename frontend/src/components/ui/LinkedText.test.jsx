import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import LinkedText from './LinkedText'

describe('LinkedText', () => {
    it('주소만 새 창 링크로 바꾸고 나머지 글과 태그 모양 글자는 그대로', () => {
        const { container } = render(<p><LinkedText text={'<b>추천</b> https://example.com/a를 들어 보세요'} /></p>)

        const link = screen.getByRole('link', { name: 'https://example.com/a(새 창)' })
        expect(link).toHaveAttribute('href', 'https://example.com/a')
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc')
        expect(container).toHaveTextContent('<b>추천</b> https://example.com/a (새 창)를 들어 보세요')
        expect(container.querySelector('b')).toBeNull()
    })

    it('비어 있으면 아무것도 그리지 않음', () => {
        const { container } = render(<LinkedText text={null} />)
        expect(container).toBeEmptyDOMElement()
    })
})
