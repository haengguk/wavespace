import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import OnboardingLayout from './OnboardingLayout'

const renderLayout = (props = {}) => render(
    <OnboardingLayout step={2} onPrev={vi.fn()} onNext={vi.fn()} onLater={vi.fn()} nextLabel="다음" {...props}>
        <p>단계 본문</p>
    </OnboardingLayout>,
)

describe('OnboardingLayout', () => {
    it('저장 실패는 본문 끝이 아니라 하단 고정 막대의 다음 단추 바로 위에 보여 줌', () => {
        const { container } = renderLayout({ error: '온보딩 단계를 저장하지 못했습니다.' })
        const alert = screen.getByRole('alert')
        const bar = screen.getByRole('button', { name: '다음' }).closest('.fixed')

        expect(alert).toHaveTextContent('온보딩 단계를 저장하지 못했습니다.')
        expect(bar).toContainElement(alert)
        expect(alert.compareDocumentPosition(screen.getByRole('button', { name: '다음' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        // 막대가 높아진 만큼 본문 아래 여백도 늘려 마지막 내용이 가리지 않도록 확보
        expect(container.firstChild.className).toContain('pb-[calc(144px+env(safe-area-inset-bottom))]')
    })

    it('오류가 없으면 막대에 안내 자리를 두지 않음', () => {
        const { container } = renderLayout()

        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(container.firstChild.className).toContain('pb-[calc(88px+env(safe-area-inset-bottom))]')
    })

    it('진행을 글자로도 보이되 낭독기에는 단계 문구 한 번만 읽힘', () => {
        renderLayout()

        expect(screen.getByText('2 / 6')).toHaveAttribute('aria-hidden', 'true')
        expect(screen.getAllByText('6단계 중 2단계')).toHaveLength(1)
    })

    it('선호 장르만 고치러 왔으면 진행 표시 없음', () => {
        renderLayout({ step: 3, singleStep: true })

        expect(screen.queryByText('3 / 6')).toBeNull()
        expect(screen.queryByRole('list', { name: '온보딩 진행' })).toBeNull()
    })

    // 하단 고정 막대가 Tab 초점을 가리지 않도록 index.css가 막대 높이(오류가 있으면 오류 두 줄까지)만큼 스크롤 여백 추가
    it('하단 고정 막대에 스크롤 여백 표시를 두고 오류가 있을 때를 구분', () => {
        const { rerender } = renderLayout()
        const bar = screen.getByRole('button', { name: '다음' }).closest('.fixed')

        expect(bar).toHaveAttribute('data-scroll-inset', 'onboarding-bar')
        expect(bar).not.toHaveAttribute('data-error')

        rerender(
            <OnboardingLayout step={2} onPrev={vi.fn()} onNext={vi.fn()} onLater={vi.fn()} nextLabel="다음" error="저장하지 못했습니다.">
                <p>단계 본문</p>
            </OnboardingLayout>,
        )
        expect(bar).toHaveAttribute('data-error')
    })
})
