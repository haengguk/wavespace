import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import { OPEN_QUICK_REVIEW_EVENT } from '../../utils/quickReview'
import { OPEN_SEARCH_EVENT } from '../../utils/searchPalette'
import { openShortcutsDialog, setSingleKeysEnabled } from '../../utils/shortcuts'
import GlobalShortcuts from './GlobalShortcuts'

describe('GlobalShortcuts', () => {
    afterEach(() => {
        vi.restoreAllMocks()
        setSingleKeysEnabled(true)
    })

    it('/ 키로 검색 이벤트를 보내고 ? 키로 단축키 안내 창을 엶', async () => {
        const onSearch = vi.fn()
        window.addEventListener(OPEN_SEARCH_EVENT, onSearch)
        try {
            const { events } = renderWithProviders(<GlobalShortcuts />)

            await events.keyboard('/')
            expect(onSearch).toHaveBeenCalledTimes(1)

            await events.keyboard('?')
            expect(await screen.findByRole('heading', { name: '키보드 단축키' })).toBeInTheDocument()
        } finally {
            window.removeEventListener(OPEN_SEARCH_EVENT, onSearch)
        }
    })

    it('입력칸 안에서는 단축키가 동작하지 않고 로그인 상태에서만 N 키로 빠른 평가를 엶', async () => {
        const onQuickReview = vi.fn()
        const toggle = vi.fn()
        window.addEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        try {
            const { events } = renderWithProviders(
                <PlayerContext.Provider value={{ current: { id: '1' }, playing: false, play: vi.fn(), toggle, isCurrent: () => false }}>
                    <input aria-label="테스트 입력" />
                    <GlobalShortcuts />
                </PlayerContext.Provider>,
                { user: { id: 1, username: 'tester' } },
            )

            await events.click(screen.getByLabelText('테스트 입력'))
            await events.keyboard('n')
            expect(onQuickReview).not.toHaveBeenCalled()

            screen.getByLabelText('테스트 입력').blur()
            await events.keyboard('n')
            expect(onQuickReview).toHaveBeenCalledTimes(1)

            await events.keyboard(' ')
            expect(toggle).toHaveBeenCalledTimes(1)
        } finally {
            window.removeEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        }
    })

    it('안내 창에서 한 글자 단축키를 끄면 /, N, ?만 멈추고, 이 기기에 저장되며, 창은 다른 길로 다시 열어 켤 수 있음', async () => {
        const onSearch = vi.fn()
        const onQuickReview = vi.fn()
        const toggle = vi.fn()
        window.addEventListener(OPEN_SEARCH_EVENT, onSearch)
        window.addEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        const ui = (
            <PlayerContext.Provider value={{ current: { id: '1' }, playing: false, play: vi.fn(), toggle, isCurrent: () => false }}>
                <GlobalShortcuts />
            </PlayerContext.Provider>
        )
        try {
            const { events, unmount } = renderWithProviders(ui, { user: { id: 1, username: 'tester' } })
            await events.keyboard('?')
            const control = screen.getByRole('switch', { name: '한 글자 단축키 사용' })
            expect(control).toBeChecked()
            expect(control).toHaveAccessibleDescription('끄면 /, N, ?, Z 키가 동작하지 않습니다. 이 기기에만 저장됩니다.')

            await events.click(control)
            expect(control).not.toBeChecked()
            const row = (label) => screen.getByText(label).parentElement
            expect(within(row('곡·앨범 바로 평가하기')).getByText('꺼짐')).toBeInTheDocument()
            expect(within(row('방금 넘기거나 담은 곡 되돌리기')).getByText('꺼짐')).toBeInTheDocument()
            // 조합키와 방향키는 그대로
            expect(within(row('통합 검색 열기')).getByText(/K$/)).toBeInTheDocument()
            expect(within(row('담기')).getByText('→')).toBeInTheDocument()
            unmount()

            // 새로 열어도 유지
            const next = renderWithProviders(ui, { user: { id: 1, username: 'tester' } })
            await next.events.keyboard('/n?')
            expect(onSearch).not.toHaveBeenCalled()
            expect(onQuickReview).not.toHaveBeenCalled()
            expect(screen.queryByRole('dialog')).toBeNull()
            await next.events.keyboard(' ')
            expect(toggle).toHaveBeenCalledTimes(1)

            act(() => openShortcutsDialog())
            expect(screen.getByRole('switch', { name: '한 글자 단축키 사용' })).not.toBeChecked()
        } finally {
            window.removeEventListener(OPEN_SEARCH_EVENT, onSearch)
            window.removeEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        }
    })

    it('저장소를 못 쓰면 이번 방문에만 꺼짐', async () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
        const { events } = renderWithProviders(<GlobalShortcuts />)

        await events.keyboard('?')
        await events.click(screen.getByRole('switch', { name: '한 글자 단축키 사용' }))

        expect(screen.getByRole('switch', { name: '한 글자 단축키 사용' })).not.toBeChecked()
    })
})
