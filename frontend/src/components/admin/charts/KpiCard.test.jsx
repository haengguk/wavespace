import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import KpiCard, { KpiGrid } from './KpiCard'

describe('KpiCard', () => {
    it('라벨·값·증감을 보이고 낭독기에는 비교 문장 전체', () => {
        render(<KpiCard label="신규 가입" value={6} previous={0} unit="명" compareLabel="이전 30일" />)

        expect(screen.getByText('신규 가입')).toBeInTheDocument()
        expect(screen.getByText('6명', { selector: '[aria-hidden="true"]' })).toBeInTheDocument()
        expect(screen.getByText(/이전 30일 0명보다 6명 늘어남/)).toHaveClass('sr-only')
    })

    it('값과 단위는 숫자 중간에서 줄바꿈하지 않는 한 덩어리', () => {
        const { container } = render(<KpiCard label="평균 별점" value={1284} unit="건" />)

        const value = container.querySelector('.text-stat')
        expect(value).toHaveClass('whitespace-nowrap')
        expect(value).toHaveTextContent('1,284건')
    })

    it('이전 값이 10 이상이면 백분율로 줄어듦', () => {
        render(<KpiCard label="평가·리뷰" value={88} previous={100} />)

        expect(screen.getByText('12%')).toBeInTheDocument()
        expect(screen.getByText(/12% 줄어듦/)).toBeInTheDocument()
    })

    it('비교 값이 없으면 증감 없이 값만, 값이 없으면 줄표', () => {
        const { container } = render(<KpiCard label="리스트" value={null} previous={null} />)

        expect(screen.getByText('—')).toBeInTheDocument()
        expect(container.querySelector('[data-verdict]')).toBeNull()
        expect(screen.queryByText(/늘어남|줄어듦/)).not.toBeInTheDocument()
    })

    it('줄어야 좋은 지표가 늘면 빨강 굵은 글자와 "나빠짐"', () => {
        const { container } = render(<KpiCard label="처리 대기 신고" value={4} previous={2} unit="건" goodWhen="down" />)

        expect(container.querySelector('[data-verdict="bad"]')).toHaveClass('font-semibold', 'text-mb-danger')
        expect(screen.getByText(/2건 늘어남, 나빠짐/)).toBeInTheDocument()
    })

    it('좋은 방향이면 초록 굵은 글자와 "좋아짐"', () => {
        const { container } = render(<KpiCard label="신규 가입" value={6} previous={2} goodWhen="up" />)

        expect(container.querySelector('[data-verdict="good"]')).toHaveClass('font-semibold', 'text-[color:var(--mb-adm-good-text)]')
        expect(screen.getByText(/4 늘어남, 좋아짐/)).toBeInTheDocument()
    })

    it('방향을 정하지 않은 지표의 증감은 보조 글자 그대로', () => {
        const { container } = render(<KpiCard label="판단" value={6} previous={2} />)

        expect(container.querySelector('[data-verdict]')).toBeNull()
        expect(screen.getByText(/4 늘어남/).parentElement).toHaveClass('text-mb-text-2')
    })

    it('흐름이 있으면 마지막 칸을 강조한 스파크라인을 바닥에 둠', () => {
        const { container } = render(<KpiCard label="방문 회원" value={8} trend={[1, 0, 2, 3]} />)

        expect(container.querySelectorAll('[data-current]')).toHaveLength(1)
    })

    it('onSelect를 주면 카드 전체가 펼침 단추', async () => {
        const user = userEvent.setup()
        const onSelect = vi.fn()
        render(
            <KpiGrid>
                <KpiCard label="신규 가입" value={6} onSelect={onSelect} selected={false} controls="signup-series" />
            </KpiGrid>,
        )

        const button = screen.getByRole('button', { name: /신규 가입/ })
        expect(button).toHaveAttribute('aria-expanded', 'false')
        expect(button).toHaveAttribute('aria-controls', 'signup-series')
        await user.click(button)
        expect(onSelect).toHaveBeenCalledTimes(1)
    })
})
