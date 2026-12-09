import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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
})
