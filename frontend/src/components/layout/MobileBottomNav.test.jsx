import { act, screen } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { OPEN_QUICK_REVIEW_EVENT } from '../../utils/quickReview'
import { FALLBACK_DARK, FALLBACK_LIGHT } from '../../utils/coverTone'
import { expectsSession } from '../../utils/sessionHint'
import MobileBottomNav from './MobileBottomNav'
import { clearCoverHead, setCoverHead } from './coverHeadStore'

vi.mock('../../utils/sessionHint', () => ({ expectsSession: vi.fn(() => false) }))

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
            expect(screen.getByRole('link', { name: '음악' })).toHaveAttribute('aria-current', 'page')
            expect(document.documentElement.dataset.bottomNav).toBe('1')

            await events.click(screen.getByRole('button', { name: '곡·앨범 평가하기' }))
            expect(onQuickReview).toHaveBeenCalledTimes(1)
        } finally {
            window.removeEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        }
    })

    it('로그인 전 평가 탭은 로그인 화면으로 가는 링크이고 보던 화면을 함께 넘김', async () => {
        const LoginProbe = () => {
            const { pathname, state } = useLocation()
            return <output>{`${pathname} ← ${state?.from?.pathname ?? ''}${state?.from?.search ?? ''}`}</output>
        }
        const { events } = renderWithProviders(<><MobileBottomNav /><LoginProbe /></>, { route: '/songs?tab=albums' })

        expect(screen.queryByRole('button', { name: '곡·앨범 평가하기' })).not.toBeInTheDocument()
        const rate = screen.getByRole('link', { name: '로그인하고 평가하기' })
        expect(rate).toHaveAttribute('href', '/login')
        await events.click(rate)
        expect(screen.getByText('/login ← /songs?tab=albums')).toBeInTheDocument()
    })

    it('로그인 단서가 있는데 서버에 닿지 못하면 회원 탭을 유지하고, 평가는 이유를 알리며 다시 확인', async () => {
        expectsSession.mockReturnValue(true)
        const onQuickReview = vi.fn()
        window.addEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        const { auth, events } = renderWithProviders(<MobileBottomNav />, { route: '/', auth: { status: 'offline' } })

        expect(screen.getByRole('link', { name: '나' })).toHaveAttribute('href', '/profile')
        expect(screen.queryByRole('link', { name: '로그인' })).toBeNull()

        await events.click(screen.getByRole('button', { name: '곡·앨범 평가하기' }))
        expect(auth.retrySession).toHaveBeenCalledTimes(1)
        expect(screen.getByText('로그인 상태를 확인하고 있습니다. 잠시 후 다시 눌러 주세요.')).toBeInTheDocument()
        expect(onQuickReview).not.toHaveBeenCalled()
        window.removeEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReview)
        expectsSession.mockReturnValue(false)
    })

    it('찾기 탭은 상단 검색 팔레트의 돋보기와 구분되는 나침반 아이콘', () => {
        renderWithProviders(<MobileBottomNav />, { route: '/songs' })
        const discover = screen.getByRole('link', { name: '음악' })
        expect(discover).toHaveAttribute('href', '/songs')
        expect(discover.querySelector('svg[data-icon="compass"]')).not.toBeNull()
    })

    it('다섯 탭 모두 같은 크기의 채움형 아이콘이고, 평가도 다른 탭과 같은 색을 따름', () => {
        const { container } = renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route: '/songs' })
        const icons = [...container.querySelectorAll('.mb-nav-tab svg')]
        expect(icons.map((icon) => icon.dataset.icon)).toEqual(['home', 'compass', 'plus', 'chat', 'person'])
        icons.forEach((icon) => {
            expect(icon).toHaveAttribute('fill', 'currentColor')
            expect(icon).toHaveClass('mb-nav-icon', 'h-[22px]', 'w-[22px]')
        })
        expect(screen.getByRole('button', { name: '곡·앨범 평가하기' })).toHaveClass('text-mb-text-2')
    })

    it('어두운 색 면이 탭바 자리까지 내려온 동안만 그 색을 머금은 어두운 유리', () => {
        renderWithProviders(<MobileBottomNav />, { route: '/songs' })
        const nav = screen.getByRole('navigation', { name: '하단 메뉴' })
        const tint = () => nav.style.getPropertyValue('--mb-dock-tint')
        // 투명 테두리를 빼면 높이가 64px보다 2px 낮아져 --mb-bottom-nav-h와 어긋남
        expect(nav).toHaveClass('mb-dock-glass', 'border', 'border-transparent', 'p-1')
        expect(nav).toHaveAttribute('data-tone', 'light')

        act(() => setCoverHead('head', { tone: FALLBACK_DARK }))
        expect(nav).toHaveAttribute('data-tone', 'light')

        act(() => setCoverHead('head', { overDock: true }))
        expect(nav).toHaveAttribute('data-tone', 'dark')
        expect(tint()).toBe(FALLBACK_DARK.cover)

        act(() => setCoverHead('head', { tone: FALLBACK_LIGHT }))
        expect(nav).toHaveAttribute('data-tone', 'light')
        expect(tint()).toBe('')

        act(() => setCoverHead('head', { tone: FALLBACK_DARK, slow: true }))
        expect(nav).toHaveAttribute('data-slow')
        act(() => clearCoverHead('head'))
        expect(nav).toHaveAttribute('data-tone', 'light')
        expect(nav).not.toHaveAttribute('data-slow')
    })

    it('낮은 화면에서는 탭을 44px로 줄이고, 아이콘만 남는 폭에서도 이름은 낭독기에 남도록 글자를 따로 묶음', () => {
        const { container } = renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route: '/songs' })
        const tabs = [...container.querySelectorAll('.mb-nav-tab')]
        expect(tabs).toHaveLength(5)
        tabs.forEach((tab) => expect(tab).toHaveClass('h-[54px]', '[@media(max-height:500px)]:h-11'))
        expect([...container.querySelectorAll('.mb-nav-label')].map((label) => label.textContent)).toEqual(['홈', '음악', '평가', '커뮤니티', '나'])
        expect(screen.getByRole('navigation', { name: '하단 메뉴' })).toHaveClass('mb-bottom-nav')
    })

    // [주소, 켜질 탭, aria-current]. 탭의 목적지 화면만 page, 같은 구역의 다른 화면은 true
    it.each([
        ['/', '홈', 'page'],
        ['/songs', '음악', 'page'],
        ['/songs/945578427', '음악', 'true'],
        ['/dig', '음악', 'true'],
        ['/dig/saved', '음악', 'true'],
        ['/reviews', '음악', 'true'],
        ['/reviews/7', '음악', 'true'],
        ['/lists', '음악', 'true'],
        ['/lists/3', '음악', 'true'],
        ['/concerts', '음악', 'true'],
        ['/concerts/PF1', '음악', 'true'],
        ['/setlists/abc', '음악', 'true'],
        ['/community', '커뮤니티', 'page'],
        ['/board/12', '커뮤니티', 'true'],
        ['/members', '커뮤니티', 'true'],
        ['/users/2', '커뮤니티', 'true'],
        ['/users/12/history', '커뮤니티', 'true'],
        ['/profile', '나', 'page'],
        ['/profile/edit', '나', 'true'],
        ['/users/1', '나', 'true'],
        ['/users/1/history', '나', 'true'],
    ])('%s에서는 %s 탭 하나만 현재 위치(%s)', (route, name, current) => {
        renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route })

        const marked = screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'))
        expect(marked.map((link) => [link.textContent, link.getAttribute('aria-current')])).toEqual([[name, current]])
        expect(marked[0]).toHaveClass('text-[color:var(--mb-dock-active)]')
    })

    it('둥근 바탕은 고른 탭 자리로 옮겨 가고, 켜진 탭이 없으면 놓이지 않음', async () => {
        const { container, events, unmount } = renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route: '/songs' })
        const thumb = container.querySelector('.mb-nav-thumb')
        expect(thumb).toHaveStyle({ transform: 'translateX(100%)' })
        expect(thumb).toHaveAttribute('aria-hidden', 'true')

        await events.click(screen.getByRole('link', { name: '커뮤니티' }))
        expect(container.querySelector('.mb-nav-thumb')).toBe(thumb)
        expect(thumb).toHaveStyle({ transform: 'translateX(300%)' })
        unmount()

        const privacy = renderWithProviders(<MobileBottomNav />, { route: '/privacy' })
        expect(privacy.container.querySelector('.mb-nav-thumb')).toBeNull()
    })

    it('어느 구역도 아닌 화면과, 내 프로필인지 아직 모르는 프로필에서는 탭을 켜지 않음', () => {
        const { unmount } = renderWithProviders(<MobileBottomNav />, { route: '/privacy' })
        expect(screen.getAllByRole('link').some((link) => link.hasAttribute('aria-current'))).toBe(false)
        unmount()

        expectsSession.mockReturnValue(true)
        renderWithProviders(<MobileBottomNav />, { route: '/users/1', auth: { status: 'loading', loading: true } })
        expect(screen.getAllByRole('link').some((link) => link.hasAttribute('aria-current'))).toBe(false)
        expectsSession.mockReturnValue(false)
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

    it('비로그인 첫 화면(브랜드 랜딩)에서는 하단 탭을 숨기고, 로그인한 첫 화면에서는 보임', () => {
        const { unmount } = renderWithProviders(<MobileBottomNav />, { route: '/' })
        expect(screen.queryByRole('navigation', { name: '하단 메뉴' })).toBeNull()
        unmount()

        renderWithProviders(<MobileBottomNav />, { user: { id: 1, username: 'tester' }, route: '/' })
        expect(screen.getByRole('navigation', { name: '하단 메뉴' })).toBeInTheDocument()
    })

    it('로그인·가입·메일 인증 화면에서도 폼과 키보드 자리를 위해 하단 탭을 숨김', () => {
        for (const route of ['/login', '/signup', '/verify-email']) {
            const { unmount } = renderWithProviders(<MobileBottomNav />, { route })
            expect(screen.queryByRole('navigation', { name: '하단 메뉴' })).toBeNull()
            unmount()
        }
    })
})
