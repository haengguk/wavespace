import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import HideDialog from './HideDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const renderDialog = () => {
    const onClose = vi.fn()
    const onHidden = vi.fn()
    const result = renderWithProviders(
        <HideDialog targetType="LIST" targetId={7} noun="리스트" onHidden={onHidden} onClose={onClose} />,
        { user: { id: 1, username: 'wavespace', role: 'ADMIN' } },
    )
    return { ...result, onClose, onHidden }
}

describe('HideDialog', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('처음 초점은 취소이고, 취소하면 아무것도 보내지 않고 닫힘', async () => {
        const { events, onClose, onHidden } = renderDialog()

        expect(screen.getByRole('dialog', { name: '이 리스트를 숨기시겠습니까?' })).toHaveAccessibleDescription(/되돌릴 수 없습니다/)
        expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()
        await events.click(screen.getByRole('button', { name: '취소' }))

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
        expect(onHidden).not.toHaveBeenCalled()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('바깥을 눌러도 닫히지 않음', () => {
        const { onClose } = renderDialog()
        const dialog = screen.getByRole('dialog')

        fireEvent.mouseDown(dialog)
        fireEvent.click(dialog)

        expect(dialog).toHaveAttribute('open')
        expect(onClose).not.toHaveBeenCalled()
    })

    it('앞뒤 공백을 뺀 메모와 함께 숨기고, 창이 닫힌 뒤 알림과 뒤처리를 이어 감', async () => {
        api.post.mockResolvedValue({})
        const { events, onClose, onHidden } = renderDialog()

        await events.type(screen.getByLabelText(/^메모/), '  광고 리스트 ')
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'LIST', targetId: 7, note: '광고 리스트' })
        await waitFor(() => expect(onHidden).toHaveBeenCalledTimes(1))
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(screen.getByText('리스트를 숨겼습니다.')).toBeInTheDocument()
    })

    it('실패하면 서버 이유를 보이고 메모를 남긴 채 다시 할 수 있음', async () => {
        api.post.mockRejectedValue({ response: { status: 409, data: { message: '이미 삭제된 콘텐츠입니다.' } } })
        const { events, onHidden } = renderDialog()

        await events.type(screen.getByLabelText(/^메모/), '확인')
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('이미 삭제된 콘텐츠입니다.')
        expect(screen.getByLabelText(/^메모/)).toHaveValue('확인')
        expect(screen.getByRole('button', { name: '숨기기' })).toBeEnabled()
        expect(onHidden).not.toHaveBeenCalled()
    })
})
