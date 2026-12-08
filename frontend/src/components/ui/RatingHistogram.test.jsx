import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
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

    it('평가가 없으면 빈 막대 대신 한 줄 안내를 보임', () => {
        render(<RatingHistogram distribution={[]} />)

        expect(screen.queryByRole('list')).not.toBeInTheDocument()
        expect(screen.getByText(/아직 별점 분포가 없습니다/)).toBeInTheDocument()
    })

    it('선택 콜백이 있으면 평가 있는 막대를 버튼으로 노출해 별점 필터를 켜고 다시 눌러 끔', async () => {
        const onSelectRating = vi.fn()
        const user = userEvent.setup()
        const { rerender } = render(<RatingHistogram distribution={distribution} onSelectRating={onSelectRating} />)

        const barButton = screen.getByRole('button', { name: '4.5점 2명' })
        expect(barButton).toHaveAttribute('aria-pressed', 'false')
        await user.click(barButton)
        expect(onSelectRating).toHaveBeenCalledWith(4.5)

        rerender(<RatingHistogram distribution={distribution} selectedRating={4.5} onSelectRating={onSelectRating} />)
        const activeButton = screen.getByRole('button', { name: '4.5점 2명' })
        expect(activeButton).toHaveAttribute('aria-pressed', 'true')
        await user.click(activeButton)
        expect(onSelectRating).toHaveBeenLastCalledWith(null)
    })
})
