import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AvatarActionDialog from './AvatarActionDialog'

const renderDialog = (props = {}) => {
    const handlers = { onUpload: vi.fn(), onRemove: vi.fn(), onCancel: vi.fn() }
    render(<AvatarActionDialog removing={false} {...handlers} {...props} />)
    return { events: userEvent.setup(), ...handlers }
}

describe('AvatarActionDialog', () => {
    it('현재 사진 삭제는 바로 지우지 않고 확인 단계로 바꾸며 초점을 취소에 둠', async () => {
        const { events, onRemove } = renderDialog()

        await events.click(screen.getByRole('button', { name: '현재 사진 삭제' }))

        expect(onRemove).not.toHaveBeenCalled()
        expect(screen.getByRole('heading', { name: '현재 사진을 삭제하시겠습니까?' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()
        expect(screen.getByRole('dialog')).toHaveAccessibleDescription('삭제한 사진은 되살릴 수 없습니다. 다시 쓰려면 새로 올려야 합니다.')
    })

    it('확인 단계에서 사진 삭제를 누르면 삭제하고, 취소하면 처음 선택지로 돌아감', async () => {
        const { events, onRemove } = renderDialog()

        await events.click(screen.getByRole('button', { name: '현재 사진 삭제' }))
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('heading', { name: '프로필 사진 바꾸기' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '현재 사진 삭제' }))
        await events.click(screen.getByRole('button', { name: '사진 삭제' }))
        expect(onRemove).toHaveBeenCalledTimes(1)
    })
})
