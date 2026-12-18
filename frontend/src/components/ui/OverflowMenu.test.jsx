import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import OverflowMenu from './OverflowMenu'

const trigger = () => screen.getByRole('button', { name: '더 보기' })

function renderMenu() {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    const result = renderWithProviders(
        <OverflowMenu items={[{ key: 'edit', label: '수정', onSelect: onEdit }, { key: 'delete', label: '삭제', onSelect: onDelete }]} />,
    )
    return { ...result, onEdit, onDelete }
}

describe('OverflowMenu', () => {
    it('화살표로 열어 옮기고 Esc로 닫으면 초점이 단추로 돌아옴', async () => {
        const { events } = renderMenu()
        expect(trigger()).toHaveAttribute('aria-haspopup', 'menu')

        trigger().focus()
        await events.keyboard('{ArrowDown}')
        expect(trigger()).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByRole('menuitem', { name: '수정' })).toHaveFocus()
        await events.keyboard('{ArrowDown}')
        expect(screen.getByRole('menuitem', { name: '삭제' })).toHaveFocus()
        await events.keyboard('{ArrowDown}')
        expect(screen.getByRole('menuitem', { name: '수정' })).toHaveFocus()
        await events.keyboard('{End}')
        expect(screen.getByRole('menuitem', { name: '삭제' })).toHaveFocus()

        await events.keyboard('{Escape}')
        expect(trigger()).toHaveAttribute('aria-expanded', 'false')
        expect(trigger()).toHaveFocus()
    })

    it('고르면 초점을 단추로 되돌린 뒤 그 동작만 실행', async () => {
        const { events, onEdit, onDelete } = renderMenu()
        onDelete.mockImplementation(() => expect(trigger()).toHaveFocus())

        await events.click(trigger())
        await events.click(screen.getByRole('menuitem', { name: '삭제' }))

        expect(onDelete).toHaveBeenCalledTimes(1)
        expect(onEdit).not.toHaveBeenCalled()
        expect(screen.queryByRole('menu')).toBeNull()
    })

    it('메뉴가 열린 채 단추에서 벗어났다 다시 올려도 툴팁이 메뉴 위에 겹치지 않음', () => {
        vi.useFakeTimers()
        renderMenu()
        const wrapper = trigger().parentElement
        const tip = wrapper.querySelector('.mb-tooltip')
        fireEvent.click(trigger())

        fireEvent.pointerLeave(wrapper)
        fireEvent.pointerEnter(wrapper, { pointerType: 'mouse' })
        act(() => { vi.advanceTimersByTime(1000) })
        expect(screen.getByRole('menu')).toBeInTheDocument()
        expect(tip).not.toHaveAttribute('data-open')
    })

    it('아래 자리가 모자라면 위로 열되, 넘친 부분을 자르는 줄 안이라 위에서 잘리면 아래로 엶', async () => {
        const rect = (top, bottom) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top })
        const low = rect(window.innerHeight - 60, window.innerHeight - 16)
        const openAt = async (style) => {
            const { events, unmount } = renderWithProviders(
                <div data-testid="row" style={style}><OverflowMenu items={[{ key: 'report', label: '신고', onSelect: vi.fn() }]} /></div>,
            )
            screen.getByTestId('row').getBoundingClientRect = () => rect(low.top - 10, low.bottom + 100)
            trigger().getBoundingClientRect = () => low
            await events.click(trigger())
            const { className } = screen.getByRole('menu')
            unmount()
            return className
        }

        expect(await openAt({})).toContain('bottom-full')
        expect(await openAt({ overflowY: 'auto' })).toContain('top-full')
    })

    it('바깥을 누르면 닫힘', async () => {
        const { events } = renderMenu()
        await events.click(trigger())
        await events.click(document.body)
        expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    })
})
