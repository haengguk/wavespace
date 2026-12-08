import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import { OPEN_QUICK_REVIEW_EVENT } from '../../utils/quickReview'
import { OPEN_SEARCH_EVENT } from '../../utils/searchPalette'
import GlobalShortcuts from './GlobalShortcuts'

describe('GlobalShortcuts', () => {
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
})
