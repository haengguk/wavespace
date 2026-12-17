import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RatingFilterCount from './RatingFilterCount'

describe('RatingFilterCount', () => {
    it('고른 별점의 인원을 1024px 미만에서는 마우스가 있어도 보임', () => {
        render(<RatingFilterCount distribution={[{ rating: 4.5, count: 3 }]} rating={4.5} />)

        const line = screen.getByText('4.5점을 준 사람은 3명입니다.')
        expect(line).toHaveClass('lg:hidden')
        expect(line.className).not.toContain('hover:hover')
    })

    it.each([[null], [2]])('별점이 %s이면(고르지 않았거나 준 사람이 없음) 그리지 않음', (rating) => {
        const { container } = render(<RatingFilterCount distribution={[{ rating: 4.5, count: 3 }]} rating={rating} />)
        expect(container).toBeEmptyDOMElement()
    })
})
