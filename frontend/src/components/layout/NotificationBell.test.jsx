import { useState } from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { setMediaMatches } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import NotificationBell from './NotificationBell'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ITEM = {
    id: 1,
    type: 'FOLLOW',
    read: false,
    actor: { id: 7, username: 'wave_fan', avatarPath: null },
    createdAt: '2026-12-10T09:00:00',
}

function CountHarness() {
    const [count, setCount] = useState(1)
    return (
        <>
            <NotificationBell count={count} />
            <button type="button" onClick={() => setCount(2)}>새 알림</button>
        </>
    )
}

// 알림 종 뒤에 본문 영역(main)이 있는 화면
function renderBell() {
    return renderWithProviders(
        <>
            <NotificationBell count={1} />
            <main>
                <button type="button">본문 단추</button>
            </main>
        </>,
    )
}

describe('NotificationBell', () => {
    // 패널은 지연 로딩이라 첫 import가 기본 대기 시간을 넘지 않도록 미리 불러 둠
    beforeAll(() => import('../notifications/NotificationPanel'))

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.get.mockResolvedValue({ data: { items: [ITEM], nextCursor: null } })
        api.post.mockResolvedValue({})
    })

    // 배지 글자는 18px 원에 담는 12px 예외 크기(DESIGN Badge). 개수는 단추 이름으로 읽혀 배지는 보조 표시
    it('개수 배지는 보조기기에서 숨기고 단추 이름이 개수를 읽음', () => {
        renderWithProviders(<NotificationBell count={12} />)

        const bell = screen.getByRole('button', { name: '알림, 안 읽음 12개' })
        const badge = bell.querySelector('[aria-hidden="true"].rounded-full')
        expect(badge).toHaveTextContent('9+')
        expect(badge).toHaveClass('h-[18px]', 'text-xs')
    })

    it('새 알림이 와도 종은 움직이지 않고 배지 숫자만 바뀜', () => {
        const view = renderWithProviders(<CountHarness />)
        const icon = screen.getByRole('button', { name: '알림, 안 읽음 1개' }).querySelector('svg')
        const classes = icon.getAttribute('class')

        fireEvent.click(view.getByRole('button', { name: '새 알림' }))

        const bell = screen.getByRole('button', { name: '알림, 안 읽음 2개' })
        expect(bell.querySelector('svg')).toBe(icon)
        expect(icon).toHaveAttribute('class', classes)
    })

    it('모바일 시트는 모달 대화상자로 열려 배경을 막고 초점을 안에 가둠', async () => {
        const { events } = renderBell()
        const bell = screen.getByRole('button', { name: '알림, 안 읽음 1개' })
        expect(bell).toHaveAttribute('aria-haspopup', 'dialog')

        await events.click(bell)
        const panel = await screen.findByRole('dialog', { name: '알림' })
        expect(panel).toHaveAttribute('aria-modal', 'true')
        await waitFor(() => expect(panel).toHaveFocus())
        expect(document.querySelector('main').inert).toBe(true)
        expect(document.body.style.overflow).toBe('hidden')

        const row = await within(panel).findByRole('link')
        await events.tab()
        expect(row).toHaveFocus()
        // 패널 마지막 항목에서 Tab은 본문이 아니라 종 단추로 순환
        await events.tab()
        expect(bell).toHaveFocus()
        await events.tab({ shift: true })
        expect(row).toHaveFocus()
    })

    it('Esc로 닫으면 종 단추로 초점이 돌아오고 배경 차단과 스크롤 잠금을 풂', async () => {
        const { events } = renderBell()
        const bell = screen.getByRole('button', { name: '알림, 안 읽음 1개' })

        await events.click(bell)
        const panel = await screen.findByRole('dialog', { name: '알림' })
        await waitFor(() => expect(panel).toHaveFocus())

        await events.keyboard('{Escape}')
        expect(bell).toHaveAttribute('aria-expanded', 'false')
        expect(bell).toHaveFocus()
        expect(document.querySelector('main').inert).toBe(false)
        expect(document.body.style.overflow).toBe('')
    })

    it('어둡힌 배경이나 스크린리더용 닫기 단추로 닫아도 종 단추로 초점 복귀', async () => {
        const { events, container } = renderBell()
        const bell = screen.getByRole('button', { name: '알림, 안 읽음 1개' })

        await events.click(bell)
        let panel = await screen.findByRole('dialog', { name: '알림' })
        await waitFor(() => expect(panel).toHaveFocus())
        await events.click(container.querySelector('.bg-black\\/40'))
        expect(bell).toHaveAttribute('aria-expanded', 'false')
        expect(bell).toHaveFocus()

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        await events.click(bell)
        panel = await screen.findByRole('dialog', { name: '알림' })
        const dismiss = within(panel).getByRole('button', { name: '알림 닫기' })
        expect(dismiss).toHaveAttribute('tabindex', '-1')
        await events.click(dismiss)
        expect(bell).toHaveAttribute('aria-expanded', 'false')
        expect(bell).toHaveFocus()
    })

    it('데스크톱 팝오버는 배경을 막지 않고, Tab으로 종·패널 밖에 가면 닫힘', async () => {
        setMediaMatches('(min-width: 1024px)', true)
        const { events } = renderWithProviders(
            <>
                <NotificationBell count={1} />
                <button type="button">사용자 메뉴</button>
            </>,
        )
        const bell = screen.getByRole('button', { name: '알림, 안 읽음 1개' })

        await events.click(bell)
        const panel = await screen.findByRole('dialog', { name: '알림' })
        expect(panel).not.toHaveAttribute('aria-modal')
        expect(within(panel).queryByRole('button', { name: '알림 닫기' })).toBeNull()
        expect(bell).toHaveFocus()
        expect(document.body.style.overflow).toBe('')

        const row = await within(panel).findByRole('link')
        await events.tab()
        expect(row).toHaveFocus()
        expect(bell).toHaveAttribute('aria-expanded', 'true')

        await events.tab()
        expect(screen.getByRole('button', { name: '사용자 메뉴' })).toHaveFocus()
        expect(bell).toHaveAttribute('aria-expanded', 'false')
    })
})
