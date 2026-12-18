import { act, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { openSearchPalette } from '../../utils/searchPalette'
import { expectsSession } from '../../utils/sessionHint'
import Navbar from './Navbar'

vi.mock('../../hooks/useUnreadCount', () => ({ default: () => 0 }))
vi.mock('../../hooks/useAdminPendingCount', () => ({ default: () => 0 }))
vi.mock('../../hooks/useApiData', () => ({ useApiData: () => ({ data: null, state: 'error' }) }))
vi.mock('../../utils/sessionHint', () => ({ expectsSession: vi.fn(() => false) }))

describe('Navbar', () => {
    it('비로그인 첫 화면(브랜드 랜딩)은 자기 머리를 쓰므로 전역 머리를 그리지 않음', () => {
        renderWithProviders(<Navbar />, { route: '/' })

        expect(screen.queryByRole('banner')).toBeNull()
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('랜딩에는 검색칸·검색 단추 없이 Ctrl K와 / 요청으로만 검색 창을 엶', async () => {
        const { events } = renderWithProviders(<Navbar />, { route: '/' })
        expect(screen.queryByRole('button')).toBeNull()

        await events.keyboard('{Control>}k{/Control}')
        // 검색 창을 받는 동안의 대체 입력칸이 아니라 검색 창이 뜰 때까지
        expect(await screen.findByRole('combobox')).toHaveFocus()
        expect(screen.queryByRole('banner')).toBeNull()

        await events.click(screen.getByRole('button', { name: /검색 닫기/ }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        act(() => openSearchPalette())
        expect(screen.getByRole('combobox')).toBeInTheDocument()
    })

    it('인증 화면과 온보딩에서는 단축키로도 검색 창을 열지 않음', async () => {
        for (const route of ['/login', '/welcome/1']) {
            const { events, unmount } = renderWithProviders(<Navbar />, { route })
            await events.keyboard('{Control>}k{/Control}')
            act(() => openSearchPalette())
            expect(screen.queryByRole('dialog')).toBeNull()
            unmount()
        }
    })

    it('같은 첫 화면이라도 로그인했거나 세션 복구를 기다리는 기기는 전역 머리 유지', () => {
        const { unmount } = renderWithProviders(<Navbar />, { route: '/', user: { id: 1, username: 'tester' } })
        expect(screen.getByRole('banner')).toBeInTheDocument()
        unmount()

        expectsSession.mockReturnValue(true)
        renderWithProviders(<Navbar />, { route: '/', auth: { status: 'loading', loading: true } })
        expect(screen.getByRole('banner')).toBeInTheDocument()
        expectsSession.mockReturnValue(false)
    })

    it('로그인·가입 화면은 검색·메뉴·중복 로그인 단추 없이 로고만 둔 머리', () => {
        renderWithProviders(<Navbar />, { route: '/login' })

        expect(screen.getByRole('link', { name: /홈$/ })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '회원가입' })).toBeNull()
        expect(screen.queryByRole('link', { name: '로그인' })).toBeNull()
        expect(screen.queryByRole('button', { name: /검색/ })).toBeNull()
    })

    it('로그인 단서가 없는 첫 방문은 세션 확인 중에도 비로그인 머리를 바로 그리고, 첫 화면에서는 랜딩 머리에 맡김', () => {
        expectsSession.mockReturnValue(false)
        const { unmount } = renderWithProviders(<Navbar />, { route: '/songs', auth: { status: 'loading', loading: true } })
        expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument()
        unmount()

        renderWithProviders(<Navbar />, { route: '/', auth: { status: 'loading', loading: true } })
        expect(screen.queryByRole('banner')).toBeNull()
    })

    it('로그인 단서가 있으면 세션 확인 중에는 로그인 단추 대신 같은 크기의 빈 자리', () => {
        expectsSession.mockReturnValue(true)
        renderWithProviders(<Navbar />, { route: '/', auth: { status: 'loading', loading: true } })

        expect(screen.queryByRole('link', { name: '로그인' })).toBeNull()
        expectsSession.mockReturnValue(false)
    })

    it('로그인 단서가 있는데 서버에 닿지 못하면 로그인·가입 단추 대신 연결 확인 중 상태를 보임', async () => {
        expectsSession.mockReturnValue(true)
        const { events } = renderWithProviders(<Navbar />, { route: '/', auth: { status: 'offline' } })

        expect(screen.getByRole('banner')).toBeInTheDocument()
        expect(screen.getByText('연결 확인 중')).toBeInTheDocument()
        expect(screen.getByRole('img', { name: '연결 확인 중' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '메뉴 열기' }))
        expect(within(screen.getByRole('dialog', { name: '메뉴' })).getByText('연결 확인 중')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '로그인' })).toBeNull()
        expect(screen.queryByRole('link', { name: '회원가입' })).toBeNull()
        expectsSession.mockReturnValue(false)
    })

    it('로그인 단서가 없으면 서버에 닿지 못해도 로그인·가입 단추 유지', () => {
        renderWithProviders(<Navbar />, { route: '/songs', auth: { status: 'offline' } })

        expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument()
        expect(screen.queryByText('연결 확인 중')).toBeNull()
    })

    it('모바일 메뉴는 하단 탭바 중복 항목을 빼고, 이동 뒤 로고로 돌아와도 다시 열리지 않음', async () => {
        const { events, getLocation } = renderWithProviders(<Navbar />, {
            user: { id: 1, username: 'tester' },
            route: '/',
        })

        await events.click(screen.getByRole('button', { name: '메뉴 열기' }))
        const menu = screen.getByRole('navigation', { name: '모바일 메뉴' })
        expect(within(menu).queryByRole('link', { name: '음악 찾기' })).toBeNull()
        expect(within(menu).queryByRole('link', { name: '디깅' })).toBeNull()
        expect(within(menu).getByRole('link', { name: '커뮤니티' })).toHaveAttribute('href', '/community')
        expect(within(menu).queryByRole('link', { name: '내 프로필' })).toBeNull()
        expect(within(menu).getByRole('link', { name: '회원' })).toHaveAttribute('href', '/members')
        expect(within(menu).getByRole('link', { name: '계정 설정' })).toBeInTheDocument()

        await events.click(within(menu).getByRole('link', { name: '새로 나온 앨범' }))
        expect(getLocation().pathname).toBe('/new-releases')
        expect(screen.queryByRole('navigation', { name: '모바일 메뉴' })).toBeNull()

        await events.click(screen.getByRole('link', { name: /홈$/ }))
        expect(getLocation().pathname).toBe('/')
        expect(screen.queryByRole('navigation', { name: '모바일 메뉴' })).toBeNull()
    })

    it('하단 탭에 없는 커뮤니티는 글 상세(/board)에서도 모바일 메뉴에 현재 위치로 표시', async () => {
        const { events } = renderWithProviders(<Navbar />, { user: { id: 1, username: 'tester' }, route: '/board/12' })

        await events.click(screen.getByRole('button', { name: '메뉴 열기' }))
        const menu = within(screen.getByRole('navigation', { name: '모바일 메뉴' }))
        expect(menu.getByRole('link', { name: '커뮤니티' })).toHaveClass('font-semibold')
        expect(menu.getByRole('link', { name: '공연' })).not.toHaveClass('font-semibold')
    })

    it('모바일 메뉴 서랍은 이름 있는 모달 대화상자이고 Esc로 닫으면 메뉴 단추로 초점 복귀', async () => {
        const { events } = renderWithProviders(
            <>
                <Navbar />
                <main><button type="button">본문 단추</button></main>
            </>,
            { user: { id: 1, username: 'tester' }, route: '/' },
        )
        const toggle = screen.getByRole('button', { name: '메뉴 열기' })

        await events.click(toggle)
        const drawer = screen.getByRole('dialog', { name: '메뉴' })
        expect(drawer).toHaveAttribute('aria-modal', 'true')
        expect(drawer).toHaveAttribute('id', toggle.getAttribute('aria-controls'))
        expect(drawer).toContainElement(screen.getByRole('navigation', { name: '모바일 메뉴' }))
        expect(drawer).toHaveFocus()
        expect(document.querySelector('main').inert).toBe(true)
        expect(document.body.style.overflow).toBe('hidden')
        // 대화상자 밖 X 단추 대신 스크린리더가 닿는 닫기. Tab 순서 밖
        expect(within(drawer).getByRole('button', { name: '메뉴 닫기' })).toHaveAttribute('tabindex', '-1')
        // 색 머리 화면에서 막대의 반투명 바탕색을 물려받지 않게 하는 표식(index.css)
        expect(drawer).toHaveClass('mb-paper')

        // 마지막 항목(로그아웃)에서 Tab은 본문이 아니라 메뉴 단추로 순환
        within(drawer).getByRole('button', { name: '로그아웃' }).focus()
        await events.tab()
        expect(toggle).toHaveFocus()

        within(drawer).getByRole('link', { name: '회원' }).focus()
        await events.keyboard('{Escape}')
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(toggle).toHaveFocus()
        expect(document.querySelector('main').inert).toBe(false)
        expect(document.body.style.overflow).toBe('')
    })

    it('데스크톱 사용자 메뉴도 모바일 서랍과 같은 계정 설정 링크를 두고, 회원 목록도 이 메뉴에서 엶', async () => {
        const { events, getLocation } = renderWithProviders(<Navbar />, {
            user: { id: 1, username: 'tester' },
            route: '/reviews',
        })

        await events.click(screen.getByRole('button', { name: 'tester' }))
        const menu = document.getElementById('user-menu')
        const links = within(menu).getAllByRole('link').map((link) => [link.textContent.trim(), link.getAttribute('href')])
        expect(links).toEqual([['내 프로필', '/profile'], ['계정 설정', '/profile/edit'], ['회원', '/members']])

        await events.click(within(menu).getByRole('link', { name: '계정 설정' }))
        expect(getLocation().pathname).toBe('/profile/edit')
        expect(document.getElementById('user-menu')).toBeNull()
    })

    it('커뮤니티 메뉴는 /community로 가고, /board 아래 글 상세에서도 현재 메뉴로 표시', () => {
        renderWithProviders(<Navbar />, { route: '/board/12' })

        const nav = screen.getByRole('navigation', { name: '주요 메뉴' })
        const community = within(nav).getByRole('link', { name: '커뮤니티' })
        expect(community).toHaveAttribute('href', '/community')
        expect(community).toHaveClass('text-mb-text')
        expect(within(nav).getByRole('link', { name: '리뷰' })).toHaveClass('text-mb-text-2')
    })

    it('세트리스트 상세에서는 공연을 현재 메뉴로 표시', () => {
        renderWithProviders(<Navbar />, { route: '/setlists/337c0cfd' })

        const nav = screen.getByRole('navigation', { name: '주요 메뉴' })
        expect(within(nav).getByRole('link', { name: '공연' })).toHaveClass('text-mb-text')
        expect(within(nav).getByRole('link', { name: '리스트' })).toHaveClass('text-mb-text-2')
    })

    it('데스크톱 메뉴 링크와 검색 트리거는 44px 높이', () => {
        renderWithProviders(<Navbar />, { route: '/reviews' })

        const nav = screen.getByRole('navigation', { name: '주요 메뉴' })
        const items = within(nav).getAllByRole('link')
        expect(items.map((item) => item.textContent)).toEqual(['리뷰', '리스트', '커뮤니티', '공연'])
        items.forEach((item) => expect(item).toHaveClass('h-11'))
        expect(within(nav).getByRole('button', { name: '음악' })).toHaveClass('h-11')
        const trigger = screen.getAllByRole('button').find((button) => button.textContent.includes('음악, 회원, 리스트 검색'))
        expect(trigger).toHaveClass('h-11')
    })

    it('관리자는 관리 링크를 상단 메뉴 줄이 아니라 프로필 메뉴에서 엶', async () => {
        const { events } = renderWithProviders(<Navbar />, {
            user: { id: 1, username: 'admin', role: 'ADMIN' },
            route: '/reviews',
        })

        const nav = screen.getByRole('navigation', { name: '주요 메뉴' })
        expect(within(nav).queryByRole('link', { name: /관리/ })).toBeNull()

        await events.click(screen.getByRole('button', { name: /^admin/ }))
        const menu = document.getElementById('user-menu')
        expect(within(menu).getByRole('link', { name: /^관리/ })).toHaveAttribute('href', '/admin')
    })
})
