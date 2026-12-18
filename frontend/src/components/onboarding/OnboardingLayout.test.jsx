import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { coverTone, FALLBACK_DARK } from '../../utils/coverTone'
import OnboardingLayout from './OnboardingLayout'

const layout = (props = {}) => (
    <OnboardingLayout step={2} tone={FALLBACK_DARK} stage={<h1>단계 제목</h1>} onPrev={vi.fn()} onNext={vi.fn()} onLater={vi.fn()} nextLabel="다음" {...props}>
        <p>단계 본문</p>
    </OnboardingLayout>
)
const renderLayout = (props) => render(layout(props))
const barOf = () => screen.getByRole('button', { name: '다음' }).closest('[data-scroll-inset]')

describe('OnboardingLayout', () => {
    it('저장 실패는 본문 끝이 아니라 하단 막대의 다음 단추 바로 위에 보여 줌', () => {
        const { container } = renderLayout({ error: '온보딩 단계를 저장하지 못했습니다.' })
        const alert = screen.getByRole('alert')

        expect(alert).toHaveTextContent('온보딩 단계를 저장하지 못했습니다.')
        expect(barOf()).toContainElement(alert)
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

        expect(screen.getByText('2 / 4')).toHaveAttribute('aria-hidden', 'true')
        expect(screen.getAllByText('4단계 중 2단계')).toHaveLength(1)
    })

    it('선호 장르만 고치러 왔으면 진행 표시와 이전 없이 취소와 저장만', () => {
        renderLayout({ step: 1, singleStep: true, laterLabel: '취소', nextLabel: '저장' })

        expect(screen.queryByText('1 / 4')).toBeNull()
        expect(screen.queryByRole('list', { name: '온보딩 진행' })).toBeNull()
        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['취소', '저장'])
    })

    it('마지막 단계에는 나중에 하기를 두지 않음', () => {
        renderLayout({ step: 4 })

        expect(screen.queryByRole('button', { name: '나중에 하기' })).toBeNull()
    })

    // 좁은 화면의 하단 고정 막대가 Tab 초점을 가리지 않도록 index.css가 막대 높이(오류가 있으면 오류 두 줄까지)만큼 스크롤 여백 추가
    it('하단 막대는 좁은 화면에서 재생 막대 위에 고정되고 1024px부터 작업 영역 아래 칸이며, 오류가 있을 때를 구분', () => {
        const { rerender } = renderLayout()

        expect(barOf()).toHaveAttribute('data-scroll-inset', 'onboarding-bar')
        expect(barOf()).toHaveClass('fixed', 'bottom-[var(--mb-player-h)]', 'pb-[var(--mb-onboarding-pb)]', 'lg:static')
        expect(barOf()).not.toHaveAttribute('data-error')

        rerender(layout({ error: '저장하지 못했습니다.' }))
        expect(barOf()).toHaveAttribute('data-error')
    })

    it('단계를 넘겨도 스테이지 면은 그대로 남아 색만 바뀌고, 제목과 본문은 새로 들어옴', () => {
        const { container, rerender } = renderLayout()
        const stage = container.querySelector('.mb-stage')
        const title = screen.getByRole('heading', { name: '단계 제목' })
        const blue = coverTone([30, 90, 200])

        rerender(layout({ step: 3, tone: blue }))
        expect(container.querySelector('.mb-stage')).toBe(stage)
        expect(stage.style.getPropertyValue('--mb-cover')).toBe(blue.cover)
        expect(screen.getByRole('heading', { name: '단계 제목' })).not.toBe(title)
    })

    it('로고는 스테이지가 어두우면 흰색으로, 밝으면 검정으로 바뀌고 링크가 아님', () => {
        const { container, rerender } = renderLayout()
        const stage = container.querySelector('.mb-stage')
        expect(stage.style.getPropertyValue('--mb-logo-filter')).toBe('brightness(0) invert(1)')
        expect(screen.queryByRole('link')).toBeNull()

        rerender(layout({ tone: coverTone([230, 200, 60]) }))
        expect(stage.style.getPropertyValue('--mb-logo-filter')).toBe('none')
    })

    it('불러오는 중·오류 화면도 같은 틀이되 하단 막대와 나중에 하기가 없음', () => {
        const { container } = renderLayout({ stage: null, bar: false, stageOnSmall: false })

        expect(container.querySelector('.mb-stage')).toHaveClass('max-lg:hidden')
        expect(screen.queryByRole('button')).toBeNull()
        expect(screen.getByText('단계 본문')).toBeInTheDocument()
    })
})
