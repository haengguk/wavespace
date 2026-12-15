import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OwnerActions from './OwnerActions'

function Harness({ onConfirm = vi.fn() }) {
    const [confirming, setConfirming] = useState(false)
    return (
        <OwnerActions
            itemLabel="리뷰"
            confirming={confirming}
            onEdit={() => {}}
            onRequestDelete={() => setConfirming(true)}
            onConfirmDelete={onConfirm}
            onCancelDelete={() => setConfirming(false)}
        />
    )
}

describe('OwnerActions', () => {
    it('삭제 확인의 질문을 단추 묶음 이름으로 연결하고 초점은 취소에 둠', async () => {
        render(<Harness />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '삭제' }))

        const group = screen.getByRole('group', { name: '리뷰를 삭제하시겠습니까?' })
        expect(within(group).getByRole('button', { name: '취소' })).toHaveFocus()
        expect(within(group).getByRole('button', { name: '삭제' })).toBeInTheDocument()
    })

    it('취소하면 초점을 처음 누른 삭제 단추로 돌려줌', async () => {
        render(<Harness />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '삭제' }))
        await user.click(screen.getByRole('button', { name: '취소' }))

        expect(screen.queryByRole('group')).toBeNull()
        expect(screen.getByRole('button', { name: '삭제' })).toHaveFocus()
    })
})
