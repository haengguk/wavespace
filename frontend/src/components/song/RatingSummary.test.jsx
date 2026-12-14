import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RatingSummary from './RatingSummary'

const empty = { reviewCount: 0, averageRating: 0, distribution: [] }
const rated = { reviewCount: 3, averageRating: 4.5, distribution: [{ rating: 4.5, count: 2 }, { rating: 5, count: 1 }] }

describe('RatingSummary', () => {
    it('평가가 없으면 타일 하나에 안내·리뷰 쓰기 | 내 평점을 두고 빈 평균·빈 분포·평가 상태 줄은 없음', async () => {
        const onWrite = vi.fn()
        render(<RatingSummary summary={empty} myRating={0} onQuickRate={vi.fn()} onWrite={onWrite} writeLabel="리뷰 쓰기" />)

        expect(screen.getByText('아직 평가와 리뷰가 없습니다.')).toBeInTheDocument()
        expect(screen.queryByText('5점 만점')).toBeNull()
        expect(screen.queryByRole('list', { name: /별점 분포/ })).toBeNull()
        expect(screen.queryByText('아직 평가하지 않았습니다.')).toBeNull()
        expect(screen.getByRole('radiogroup', { name: '바로 별점 남기기' })).toBeInTheDocument()
        expect(screen.getByText('별을 누르거나 밀면 바로 저장됩니다.')).toBeInTheDocument()
        await userEvent.setup().click(screen.getByRole('button', { name: '리뷰 쓰기' }))
        expect(onWrite).toHaveBeenCalledTimes(1)
    })

    it('로그인 전에는 내 평점 안내가 로그인 후 평가', () => {
        render(<RatingSummary summary={empty} myRating={0} onQuickRate={vi.fn()} signedIn={false} />)

        expect(screen.getByText('로그인 후 바로 평가할 수 있습니다.')).toBeInTheDocument()
    })

    it('평가가 있으면 큰 평균과 분포, 내 평점 제목 줄 오른쪽에 삭제', () => {
        render(<RatingSummary summary={rated} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} />)

        expect(screen.getByText('4.5')).toBeInTheDocument()
        expect(screen.getByText('5점 만점')).toBeInTheDocument()
        const title = screen.getByRole('heading', { name: '내 별점' })
        expect(title.parentElement.parentElement).toContainElement(screen.getByRole('button', { name: '삭제' }))
        expect(screen.getByText('별을 누르거나 밀면 바로 저장됩니다.')).toBeInTheDocument()
    })

    it('삭제 확인은 별점만이면 내 평가, 글이 있으면 내 리뷰와 별점도 지워진다는 안내', async () => {
        const events = userEvent.setup()
        const { rerender } = render(<RatingSummary summary={rated} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} />)

        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(screen.getByRole('group', { name: '내 평가를 삭제하시겠습니까?' })).toBeInTheDocument()

        rerender(<RatingSummary summary={rated} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} withText />)
        expect(screen.getByRole('group', { name: '내 리뷰를 삭제하시겠습니까? 별점도 함께 지워집니다.' })).toBeInTheDocument()
    })
})
