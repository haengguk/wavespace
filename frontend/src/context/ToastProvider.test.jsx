import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast, useToastDismiss } from './toastState'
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

    describe('같은 종류(key) 바꿔 끼우기', () => {
        // 앱 안의 여러 화면이 차례로 부르는 상황. 단추마다 알림 하나
        function Triggers({ calls }) {
            const toast = useToast()
            const dismiss = useToastDismiss()
            return Object.entries(calls).map(([name, call]) => (
                <button key={name} type="button" onClick={() => call(toast, dismiss)}>{name}</button>
            ))
        }
        const press = (name) => fireEvent.click(screen.getByRole('button', { name }))
        const advance = (ms) => act(() => { vi.advanceTimersByTime(ms) })
        const calls = {
            'A 실패': (toast) => toast('A를 담지 못했습니다', { tone: 'error', key: 'judge' }),
            'B 실패': (toast) => toast('B를 넘기지 못했습니다', { tone: 'error', key: 'judge' }),
            '다른 알림': (toast) => toast('저장했습니다'),
            '다른 알림 2': (toast) => toast('삭제했습니다'),
            걷기: (toast, dismiss) => dismiss('judge'),
        }

        beforeEach(() => { vi.useFakeTimers() })

        it('보이는 알림을 새 alert로 바꾸고 시간을 처음부터 셈. 지난 알림은 뒤늦게 나오지 않음', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('A 실패')
            const first = screen.getByRole('alert')
            advance(3500)
            press('B 실패')

            const second = screen.getByRole('alert')
            expect(second).toHaveTextContent('B를 넘기지 못했습니다')
            expect(second).not.toBe(first)
            expect(screen.queryByText('A를 담지 못했습니다')).toBeNull()

            advance(3500)
            expect(second).not.toHaveAttribute('data-closing')
            advance(600)
            advance(200)
            expect(screen.queryByRole('alert')).toBeNull()
        })

        it('같은 문구를 다시 부르면 생략하지 않고 다시 낭독되는 새 알림으로 바꿈', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('A 실패')
            const first = screen.getByRole('alert')
            press('A 실패')
            expect(screen.getByRole('alert')).not.toBe(first)
        })

        it('줄에서 기다리는 알림은 그 자리에서 바뀌고, key가 없는 알림은 그대로 줄을 섬', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('다른 알림')
            press('A 실패')
            press('다른 알림 2')
            press('B 실패')
            expect(screen.getByRole('status')).toHaveTextContent('저장했습니다')

            fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
            advance(200)
            expect(screen.getByRole('alert')).toHaveTextContent('B를 넘기지 못했습니다')

            fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
            advance(200)
            expect(screen.queryByRole('alert')).toBeNull()
            expect(screen.getByRole('status')).toHaveTextContent('삭제했습니다')
        })

        it('알림 안에 있던 초점은 바뀐 알림의 닫기 단추로 이어지고, 초점이 있는 동안 닫히지 않음', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('A 실패')
            act(() => screen.getByRole('button', { name: '알림 닫기' }).focus())
            press('B 실패')
            expect(screen.getByRole('alert')).toHaveTextContent('B를 넘기지 못했습니다')
            expect(screen.getByRole('button', { name: '알림 닫기' })).toHaveFocus()

            advance(10000)
            expect(screen.getByRole('alert')).not.toHaveAttribute('data-closing')
        })

        it('초점이 알림 밖에 있으면 바뀌어도 초점을 가져오지 않음', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('A 실패')
            const trigger = screen.getByRole('button', { name: 'B 실패' })
            act(() => trigger.focus())
            press('B 실패')
            expect(trigger).toHaveFocus()
        })

        it('dismiss(key)는 그 종류만 걷음. 보이는 알림은 닫히는 모션을 거치고, 기다리던 알림은 나오지 않음', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('A 실패')
            press('다른 알림')
            press('걷기')
            expect(screen.getByRole('alert')).toHaveAttribute('data-closing', 'true')
            advance(200)
            expect(screen.queryByRole('alert')).toBeNull()
            expect(screen.getByRole('status')).toHaveTextContent('저장했습니다')

            press('A 실패')
            press('걷기')
            expect(screen.getByRole('status')).toHaveTextContent('저장했습니다')
            fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
            advance(200)
            expect(screen.queryByRole('alert')).toBeNull()
            expect(screen.getByRole('status')).toBeEmptyDOMElement()
        })

        it('닫히는 중에 같은 종류를 다시 부르면 새 알림이 온전히 보임', () => {
            renderWithProviders(<Triggers calls={calls} />)

            press('A 실패')
            press('걷기')
            advance(50)
            press('B 실패')
            advance(1000)
            const alert = screen.getByRole('alert')
            expect(alert).toHaveTextContent('B를 넘기지 못했습니다')
            expect(alert).not.toHaveAttribute('data-closing')
        })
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
