import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import LogoutEverywhereDialog from './LogoutEverywhereDialog'

const renderDialog = (onConfirm) => {
    const onCancel = vi.fn()
    return { ...renderWithProviders(<LogoutEverywhereDialog onConfirm={onConfirm} onCancel={onCancel} />), onCancel }
}

const confirmButton = () => screen.getByRole('button', { name: '모든 기기에서 로그아웃' })
const cancelButton = () => screen.getByRole('button', { name: '취소' })

describe('LogoutEverywhereDialog', () => {
    beforeEach(() => setReducedMotion(true))

    it('실수로 누르지 않도록 첫 초점은 취소이고, 취소하면 요청 없이 닫힘', async () => {
        const onConfirm = vi.fn()
        const { events, onCancel } = renderDialog(onConfirm)

        expect(cancelButton()).toHaveFocus()
        await events.keyboard('{Enter}')

        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(onConfirm).not.toHaveBeenCalled()
    })

    it('요청하는 동안에는 두 번 보내거나 닫을 수 없음', async () => {
        const onConfirm = vi.fn(() => new Promise(() => {}))
        const { events, onCancel } = renderDialog(onConfirm)

        await events.click(confirmButton())

        expect(screen.getByRole('button', { name: '처리 중' })).toBeDisabled()
        expect(cancelButton()).toBeDisabled()
        screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))
        expect(onCancel).not.toHaveBeenCalled()
        expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['서버가 이유를 주면 그 문구', { response: { data: { message: '잠시 뒤에 다시 시도해 주세요.' } } }, '잠시 뒤에 다시 시도해 주세요.'],
        ['이유를 모르면 기본 문구', new Error('network'), '로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
    ])('실패하면 창을 연 채 알리고 다시 시도할 수 있음: %s', async (_, failure, message) => {
        const onConfirm = vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce()
        const { events, onCancel } = renderDialog(onConfirm)

        await events.click(confirmButton())

        expect(await screen.findByText(message)).toBeInTheDocument()
        expect(onCancel).not.toHaveBeenCalled()

        await events.click(confirmButton())
        await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2))
        expect(screen.queryByText(message)).not.toBeInTheDocument()
    })
})
