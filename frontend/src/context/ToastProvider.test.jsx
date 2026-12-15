import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useToast } from './toastState'
import { renderWithProviders } from '../test/render'

function ToastTrigger({ message, options }) {
    const toast = useToast()
    return <button type="button" onClick={() => toast(message, options)}>알림 열기</button>
}

describe('ToastProvider', () => {
    it('tone="error"이면 alert 역할로 표시되고 닫기 버튼으로 닫힘', async () => {
        renderWithProviders(<ToastTrigger message="저장에 실패했습니다" options={{ tone: 'error' }} />)

        fireEvent.click(screen.getByRole('button', { name: '알림 열기' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('저장에 실패했습니다')

        fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
        expect(alert).toHaveAttribute('data-closing', 'true')
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    })

    it('오류 알림은 polite 영역 밖에 있어 라이브 영역이 겹치지 않음', async () => {
        renderWithProviders(<ToastTrigger message="저장하지 못했습니다" options={{ tone: 'error' }} />)

        fireEvent.click(screen.getByRole('button', { name: '알림 열기' }))

        const alert = await screen.findByRole('alert')
        expect(screen.getByRole('status')).not.toContainElement(alert)
    })

    it('동작이 있는 알림은 6초가 지나도 남아 있고 10초 뒤 닫힘', () => {
        vi.useFakeTimers()
        try {
            renderWithProviders(<ToastTrigger message="뺐습니다" options={{ action: { label: '되돌리기', onClick: () => {} } }} />)

            fireEvent.click(screen.getByRole('button', { name: '알림 열기' }))
            act(() => { vi.advanceTimersByTime(9000) })
            expect(screen.getByRole('button', { name: '되돌리기' })).toBeInTheDocument()

            // 10초에 닫힘 표시, 그 렌더에서 예약된 퇴장 타이머(150ms) 뒤 제거
            act(() => { vi.advanceTimersByTime(1100) })
            act(() => { vi.advanceTimersByTime(200) })
            expect(screen.queryByRole('button', { name: '되돌리기' })).toBeNull()
        } finally {
            vi.useRealTimers()
        }
    })

    describe('동작 줄(data-toast-above)', () => {
        const rect = (top, bottom) => ({ top, bottom, left: 0, right: 390, width: 390, height: bottom - top })
        // 화면 높이 844, 알림 자리 714~771
        const layout = (row) => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function measure() {
            if (this.hasAttribute('data-toast-above')) return row.current
            const lift = parseFloat(this.style?.getPropertyValue('--toast-lift')) || 0
            return rect(714 - lift, 771 - lift)
        })
        const liftOf = (toast) => toast.closest('.fixed').style.getPropertyValue('--toast-lift')
        const open = () => {
            fireEvent.click(screen.getByRole('button', { name: '알림 열기' }))
            return screen.getByRole('alert')
        }

        afterEach(() => vi.restoreAllMocks())

        it('겹치면 그 줄 위로 올라가고, 스크롤로 겹치지 않게 되면 기본 자리로 돌아옴', () => {
            const row = { current: rect(724, 820) }
            layout(row)
            renderWithProviders(
                <>
                    <ToastTrigger message="곡을 담지 못했습니다" options={{ tone: 'error' }} />
                    <div data-toast-above />
                </>,
            )

            const toast = open()
            // 771 - 724 + 간격 8
            expect(liftOf(toast)).toBe('55px')

            row.current = rect(400, 496)
            fireEvent.scroll(window)
            expect(liftOf(toast)).toBe('0px')
        })

        it('표시가 없는 화면에서는 기본 자리', () => {
            layout({ current: rect(0, 0) })
            renderWithProviders(<ToastTrigger message="저장하지 못했습니다" options={{ tone: 'error' }} />)

            expect(liftOf(open())).toBe('')
        })
    })
})
