import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import Navbar from './Navbar'

vi.mock('../../hooks/useUnreadCount', () => ({ default: () => 0 }))
vi.mock('../../hooks/useAdminPendingCount', () => ({ default: () => 0 }))

describe('Navbar', () => {
    it('모바일 메뉴에서 이동한 뒤 로고로 홈에 돌아와도 메뉴가 다시 열리지 않음', async () => {
        const { events, getLocation } = renderWithProviders(<Navbar />, {
            user: { id: 1, username: 'tester' },
            route: '/',
        })

        await events.click(screen.getByRole('button', { name: '메뉴 열기' }))
        expect(screen.getByRole('navigation', { name: '모바일 메뉴' })).toBeInTheDocument()

        await events.click(screen.getByRole('link', { name: '음악 찾기' }))
        expect(getLocation().pathname).toBe('/songs')
        expect(screen.queryByRole('navigation', { name: '모바일 메뉴' })).toBeNull()

        await events.click(screen.getByRole('link', { name: /홈$/ }))
        expect(getLocation().pathname).toBe('/')
        expect(screen.queryByRole('navigation', { name: '모바일 메뉴' })).toBeNull()
    })
})
