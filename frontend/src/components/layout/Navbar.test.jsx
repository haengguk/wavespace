import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { expectsSession } from '../../utils/sessionHint'
import Navbar from './Navbar'

vi.mock('../../hooks/useUnreadCount', () => ({ default: () => 0 }))
vi.mock('../../hooks/useAdminPendingCount', () => ({ default: () => 0 }))
vi.mock('../../utils/sessionHint', () => ({ expectsSession: vi.fn(() => false) }))

describe('Navbar', () => {
    it('로그인 단서가 없는 첫 방문은 세션 확인 중에도 랜딩 상단 바를 바로 그림', () => {
        expectsSession.mockReturnValue(false)
        renderWithProviders(<Navbar />, { route: '/', auth: { status: 'loading', loading: true } })

        expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /검색/ })).toBeNull()
    })

    it('로그인 단서가 있으면 세션 확인 중에는 로그인 단추 대신 같은 크기의 빈 자리', () => {
        expectsSession.mockReturnValue(true)
        renderWithProviders(<Navbar />, { route: '/', auth: { status: 'loading', loading: true } })

        expect(screen.queryByRole('link', { name: '로그인' })).toBeNull()
        expectsSession.mockReturnValue(false)
    })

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

    it('데스크톱 사용자 메뉴도 모바일 서랍과 같은 프로필 설정 링크를 둠', async () => {
        const { events, getLocation } = renderWithProviders(<Navbar />, {
            user: { id: 1, username: 'tester' },
            route: '/reviews',
        })

        await events.click(screen.getByRole('button', { name: 'tester' }))
        const menu = document.getElementById('user-menu')
        const links = within(menu).getAllByRole('link').map((link) => [link.textContent.trim(), link.getAttribute('href')])
        expect(links).toEqual([['내 프로필', '/profile'], ['프로필 설정', '/profile/edit']])

        await events.click(within(menu).getByRole('link', { name: '프로필 설정' }))
        expect(getLocation().pathname).toBe('/profile/edit')
        expect(document.getElementById('user-menu')).toBeNull()
    })

    it('데스크톱 메뉴 링크와 검색 트리거는 44px 높이', () => {
        renderWithProviders(<Navbar />, { route: '/reviews' })

        const nav = screen.getByRole('navigation', { name: '주요 메뉴' })
        const items = within(nav).getAllByRole('link')
        expect(items.length).toBeGreaterThanOrEqual(5)
        items.forEach((item) => expect(item).toHaveClass('h-11'))
        expect(within(nav).getByRole('button', { name: '음악' })).toHaveClass('h-11')
        const trigger = screen.getAllByRole('button').find((button) => button.textContent.includes('음악, 회원, 리스트 검색'))
        expect(trigger).toHaveClass('h-11')
    })
})
