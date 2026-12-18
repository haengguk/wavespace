import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RatingHistogram from './RatingHistogram'

const distribution = [{ rating: 4.5, count: 2 }, { rating: 5, count: 1 }]

describe('RatingHistogram', () => {
    it('기본 단위는 사람 수', () => {
        render(<RatingHistogram distribution={distribution} />)

        expect(screen.getByRole('listitem', { name: '5점 1명' })).toBeInTheDocument()
    })

    it('표가 없는 칸은 회색, 평가가 있는 칸만 앰버', () => {
        render(<RatingHistogram distribution={distribution} />)

        const barOf = (name) => screen.getByRole('listitem', { name }).querySelector('.mb-bar')
        expect(barOf('1점 0명')).toHaveClass('bg-mb-border')
        expect(barOf('1점 0명')).not.toHaveClass('bg-mb-star')
        // 축이 끊겨 보이지 않도록 바닥선 높이 유지
        expect(barOf('1점 0명')).toHaveClass('h-[3px]')
        expect(barOf('4.5점 2명')).toHaveClass('bg-mb-star')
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
    const tap = (element) => {
        fireEvent.pointerDown(element, { pointerType: 'touch' })
        fireEvent.click(element)
    }
    const tip = (container) => container.querySelector('.mb-tip')

    it('누를 수 있는 막대는 터치에서도 첫 탭에 바로 선택하고 인원을 함께 보임', () => {
        const onSelectRating = vi.fn()
        const { container, rerender } = render(<RatingHistogram distribution={distribution} onSelectRating={onSelectRating} />)

        tap(screen.getByRole('button', { name: '4.5점 2명' }))
        expect(onSelectRating.mock.calls).toEqual([[4.5]])
        expect(tip(container)).toHaveClass('opacity-100')
        expect(tip(container)).toHaveTextContent('4.5점 · 2명')

        rerender(<RatingHistogram distribution={distribution} selectedRating={4.5} onSelectRating={onSelectRating} />)
        tap(screen.getByRole('button', { name: '4.5점 2명' }))
        expect(onSelectRating).toHaveBeenLastCalledWith(null)
        expect(tip(container)).toHaveClass('opacity-0')
    })

    it('누를 수 없는 막대는 터치 첫 탭에 인원 툴팁, 두 번째 탭에 숨김', () => {
        const { container } = render(<RatingHistogram distribution={distribution} />)
        const bar = screen.getByRole('listitem', { name: '4.5점 2명' })

        tap(bar)
        expect(tip(container)).toHaveClass('opacity-100')
        tap(bar)
        expect(tip(container)).toHaveClass('opacity-0')
    })

    it('툴팁이 없는 터치 기기에서는 고른 막대의 인원을 막대 아래 글에도 남김', () => {
        render(<RatingHistogram distribution={distribution} selectedRating={4.5} onSelectRating={vi.fn()} />)

        expect(screen.getByText(/리뷰 필터 적용 중/)).toHaveTextContent('4.5점 · 2명 · 리뷰 필터 적용 중')
        expect(screen.getByText('· 2명 ·')).toHaveClass('[@media(hover:hover)]:hidden')
    })

    // 누를 수 있으면 단추에, 없으면 칸에 이름이 있음
    const barOf = (name) => screen.getByLabelText(name).querySelector('.mb-bar')

    it.each([
        ['한 명뿐이면 꽉 차지 않고 5명 기준의 20%', [{ rating: 4, count: 1 }], '4점 1명', '20%'],
        ['가장 많은 칸이 5명이면 그 칸이 꽉 참', [{ rating: 4, count: 5 }, { rating: 3, count: 1 }], '4점 5명', '100%'],
        ['5명보다 많으면 가장 많은 칸이 기준', [{ rating: 4, count: 10 }, { rating: 3, count: 5 }], '3점 5명', '50%'],
    ])('막대 높이: %s', (_, counts, name, height) => {
        render(<RatingHistogram distribution={counts} />)
        expect(barOf(name)).toHaveStyle({ height })
    })

    it('툴팁 자리로 비운 위 여백은 flushTop일 때만 줄이고 compact만으로는 그대로', () => {
        const { rerender } = render(<RatingHistogram compact distribution={distribution} />)
        expect(screen.getByRole('list').parentElement).toHaveClass('pt-7')

        rerender(<RatingHistogram compact flushTop distribution={distribution} />)
        expect(screen.getByRole('list').parentElement).toHaveClass('pt-1')
        expect(screen.getByRole('list').parentElement).not.toHaveClass('pt-7')
    })

    it('compact는 막대 영역 48px에 최소 높이 6px이고, 고를 수 있어도 아래 안내 문장을 두지 않음', () => {
        const { rerender } = render(<RatingHistogram distribution={distribution} onSelectRating={vi.fn()} />)
        expect(screen.getByRole('list')).toHaveClass('h-24')
        expect(barOf('5점 1명')).not.toHaveClass('min-h-1.5')
        expect(screen.getByText(/막대를 눌러/)).toBeInTheDocument()

        rerender(<RatingHistogram compact distribution={distribution} onSelectRating={vi.fn()} />)
        expect(screen.getByRole('list')).toHaveClass('h-12')
        expect(barOf('5점 1명')).toHaveClass('min-h-1.5')
        expect(barOf('1점 0명')).not.toHaveClass('min-h-1.5')
        expect(screen.queryByText(/막대를 눌러/)).toBeNull()
        expect(screen.getByRole('button', { name: '4.5점 2명' })).toBeInTheDocument()

        rerender(<RatingHistogram compact distribution={distribution} selectedRating={4.5} onSelectRating={vi.fn()} />)
        expect(screen.queryByText(/리뷰 필터 적용 중/)).toBeNull()
        expect(screen.getByRole('button', { name: '4.5점 2명' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('마우스를 올린 막대만 또렷하게 하는 규칙은 누를 수 있고 별점을 고르지 않은 막대에만', () => {
        const dims = (name) => /:has\(button:hover\).*:opacity-50/.test(barOf(name).className)
        const { rerender } = render(<RatingHistogram distribution={distribution} onSelectRating={vi.fn()} />)
        expect(dims('4.5점 2명')).toBe(true)
        expect(dims('1점 0명')).toBe(false)

        rerender(<RatingHistogram distribution={distribution} selectedRating={4.5} onSelectRating={vi.fn()} />)
        expect(dims('5점 1명')).toBe(false)
        expect(barOf('5점 1명')).toHaveClass('opacity-35')

        rerender(<RatingHistogram distribution={distribution} />)
        expect(dims('4.5점 2명')).toBe(false)
    })
})
