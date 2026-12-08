import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { OPEN_QUICK_REVIEW_EVENT } from '../../utils/quickReview'
import MobileBottomNav from './MobileBottomNav'

describe('MobileBottomNav', () => {
    it('5개 하단 슬롯을 표시하고 로그인 상태에서 중앙 + 버튼이 빠른 평가 이벤트를 보냄', async () => {
        const onQuickReview = vi.fn()
        window.addEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        try {
            const { events } = renderWithProviders(<MobileBottomNav />, {
                user: { id: 1, username: 'tester' },
                route: '/songs',
            })

            expect(screen.getByRole('navigation', { name: '하단 메뉴' })).toBeInTheDocument()
            expect(screen.getByRole('link', { name: '찾기' })).toHaveAttribute('aria-current', 'page')
            expect(document.documentElement.dataset.bottomNav).toBe('1')

            await events.click(screen.getByRole('button', { name: '곡·앨범 평가하기' }))
            expect(onQuickReview).toHaveBeenCalledTimes(1)
        } finally {
            window.removeEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        }
    })

    it('디깅 화면과 디깅한 곡 탭에서도 찾기 탭을 현재 위치로 표시', () => {
        const { unmount } = renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route: '/dig' })
        expect(screen.getByRole('link', { name: '찾기' })).toHaveAttribute('aria-current', 'page')
        unmount()

        renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route: '/dig/saved' })
        expect(screen.getByRole('link', { name: '찾기' })).toHaveAttribute('aria-current', 'page')
    })

    it('글쓰기와 온보딩 경로에서는 하단 탭을 숨기고 data-bottom-nav 속성을 제거', () => {
        const { unmount } = renderWithProviders(<MobileBottomNav />, {
            user: { id: 1, username: 'tester' },
            route: '/board/write',
        })
        expect(screen.queryByRole('navigation', { name: '하단 메뉴' })).toBeNull()
        expect(document.documentElement.dataset.bottomNav).toBeUndefined()
        unmount()
    })
})
