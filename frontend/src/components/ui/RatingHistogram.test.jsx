import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RatingHistogram from './RatingHistogram'

const distribution = [{ rating: 4.5, count: 2 }, { rating: 5, count: 1 }]

describe('RatingHistogram', () => {
    it('기본 단위는 사람 수', () => {
        render(<RatingHistogram distribution={distribution} />)

        expect(screen.getByRole('listitem', { name: '5점 1명' })).toBeInTheDocument()
    })

    it('한 사용자의 여러 평가 분포는 건수로', () => {
        render(<RatingHistogram distribution={distribution} unit="건" />)

        expect(screen.getByRole('listitem', { name: '4.5점 2건' })).toBeInTheDocument()
        expect(screen.getByRole('list')).toHaveAccessibleName(expect.stringContaining('5점 1건'))
    })
})
