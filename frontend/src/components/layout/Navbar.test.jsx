import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import Navbar from './Navbar'

vi.mock('../../hooks/useUnreadCount', () => ({ default: () => 0 }))
vi.mock('../../hooks/useAdminPendingCount', () => ({ default: () => 0 }))

describe('Navbar', () => {
    it('모바일 메뉴는 하단 탭바 중복 항목을 빼고, 이동 뒤 로고로 돌아와도 다시 열리지 않음', async () => {
        const { events, getLocation } = renderWithProviders(<Navbar />, {
            user: { id: 1, username: 'tester' },
            route: '/',
        })

        await events.click(screen.getByRole('button', { name: '메뉴 열기' }))
        const menu = screen.getByRole('navigation', { name: '모바일 메뉴' })
        expect(within(menu).queryByRole('link', { name: '음악 찾기' })).toBeNull()
        expect(within(menu).getByRole('link', { name: '디깅' })).toHaveAttribute('href', '/dig')
        expect(within(menu).queryByRole('link', { name: '커뮤니티' })).toBeNull()
        expect(within(menu).queryByRole('link', { name: '내 프로필' })).toBeNull()
        expect(within(menu).getByRole('link', { name: '회원' })).toHaveAttribute('href', '/members')
        expect(within(menu).getByRole('link', { name: '프로필 설정' })).toBeInTheDocument()

        await events.click(within(menu).getByRole('link', { name: '새로 나온 앨범' }))
        expect(getLocation().pathname).toBe('/new-releases')
        expect(screen.queryByRole('navigation', { name: '모바일 메뉴' })).toBeNull()

        await events.click(screen.getByRole('link', { name: /홈$/ }))
        expect(getLocation().pathname).toBe('/')
        expect(screen.queryByRole('navigation', { name: '모바일 메뉴' })).toBeNull()
    })
})
