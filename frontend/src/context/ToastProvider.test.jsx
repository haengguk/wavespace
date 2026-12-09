import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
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
})
