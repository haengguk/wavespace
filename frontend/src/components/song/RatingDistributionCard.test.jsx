import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import RatingDistributionCard from './RatingDistributionCard'

const SUMMARY = { reviewCount: 3, averageRating: 4.25, distribution: [{ rating: 4.5, count: 2 }, { rating: 4, count: 1 }] }

describe('RatingDistributionCard', () => {
    it('평균·평가 수와 낮은 분포를 보이고 막대로 별점을 고름', () => {
        const onSelectRating = vi.fn()
        render(<RatingDistributionCard summary={SUMMARY} onSelectRating={onSelectRating} className="lg:hidden" />)

        expect(screen.getByRole('heading', { level: 2, name: '별점 분포' }).closest('.lg\\:hidden')).not.toBeNull()
        expect(screen.getByText(/평가 3$/)).toHaveTextContent('4.3 / 5 · 평가 3')
        expect(screen.getByRole('list')).toHaveClass('h-12')
        fireEvent.click(screen.getByRole('button', { name: '4.5점 2명' }))
        expect(onSelectRating).toHaveBeenCalledExactlyOnceWith(4.5)
    })

    it('고를 수 없으면 수치만 보임', () => {
        render(<RatingDistributionCard summary={SUMMARY} />)
        expect(screen.getByRole('listitem', { name: '4.5점 2명' })).toBeInTheDocument()
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('평가가 하나도 없으면 빈 상태에 맡기고 그리지 않음', () => {
        const { container } = render(<RatingDistributionCard summary={{ reviewCount: 0, averageRating: 0, distribution: [] }} />)
        expect(container).toBeEmptyDOMElement()
    })

    it('내 평점을 넘기면 분포 아래에 붙이고, 평가가 하나도 없어도 같은 자리에 남겨 별 입력이 이어짐', () => {
        const { rerender } = render(<RatingDistributionCard summary={{ reviewCount: 0, averageRating: 0, distribution: [] }}><input aria-label="내 평점" /></RatingDistributionCard>)
        const mine = screen.getByRole('textbox', { name: '내 평점' })
        expect(screen.queryByRole('heading', { name: '별점 분포' })).toBeNull()

        rerender(<RatingDistributionCard summary={SUMMARY}><input aria-label="내 평점" /></RatingDistributionCard>)
        expect(screen.getByRole('textbox', { name: '내 평점' })).toBe(mine)
        expect(screen.getByRole('list', { name: /별점 분포/ }).compareDocumentPosition(mine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('받지 못하면 그 자리에서 알리고 다시 시도', () => {
        const onRetry = vi.fn()
        render(<RatingDistributionCard failed onRetry={onRetry} />)
        expect(screen.getByText('별점 분포를 불러오지 못했습니다.')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(onRetry).toHaveBeenCalledTimes(1)
    })
})
