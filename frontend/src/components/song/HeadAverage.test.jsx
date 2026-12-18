import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import HeadAverage from './HeadAverage'

describe('HeadAverage', () => {
    it('별은 반올림한 장식으로 두고 보이는 평균과 같은 값 하나만 읽음', () => {
        const { container } = render(<p><HeadAverage value={4.3} /></p>)

        expect(screen.queryByRole('img')).toBeNull()
        expect(screen.getByText('4.3')).toHaveAttribute('aria-hidden', 'true')
        container.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove())
        expect(container).toHaveTextContent(/^5점 만점에 4\.3점$/)
    })
})
