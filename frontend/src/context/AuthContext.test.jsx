import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api, { bootstrapSession, refreshSession } from '../api/axios'
import { AUTH_EXPIRED_EVENT } from '../utils/authChannel'
import { expectsSession } from '../utils/sessionHint'
import { clearAccessToken, clearLegacyStorage, setAccessToken } from '../utils/tokenStore'
import { AuthProvider } from './AuthContext'
import { useAuth } from './authState'

vi.mock('../api/axios', () => ({
    default: { get: vi.fn(), post: vi.fn() },
    bootstrapSession: vi.fn(),
    refreshSession: vi.fn(),
}))

vi.mock('../utils/tokenStore', () => ({
    clearAccessToken: vi.fn(),
    clearLegacyStorage: vi.fn(),
    setAccessToken: vi.fn(),
}))

vi.mock('../utils/sessionHint', () => ({ expectsSession: vi.fn(() => false) }))

const rejected = (status, code) => Object.assign(new Error(String(status)), { response: { status, data: { code } } })

const leaveTraces = () => {
    localStorage.setItem('wavespace.recentSearches', JSON.stringify(['아이유']))
    localStorage.setItem('wavespace_home_tab', 'friends')
    localStorage.setItem('wavespace_email_banner_hidden_until', String(Date.now() + 60000))
}
const traces = () => ['wavespace.recentSearches', 'wavespace_home_tab', 'wavespace_email_banner_hidden_until']
    .filter((key) => localStorage.getItem(key) !== null)

function AuthHarness() {
    const auth = useAuth()
    const location = useLocation()
    return (
        <div>
            <p data-testid="status">{auth.status}</p>
            <p data-testid="user">{auth.user ? auth.user.username : 'none'}</p>
            <p data-testid="notice">{auth.notice ?? ''}</p>
            <p data-testid="path">{location.pathname}</p>
            <button
                type="button"
                onClick={() => auth.login({
                    accessToken: 'tok-1',
                    expiresIn: 900,
                    user: { id: 10, username: 'alice' },
                })}
            >
                login
            </button>
            <button type="button" onClick={() => auth.logout('직접 로그아웃했습니다')}>
                logout
            </button>
            <button type="button" onClick={() => auth.updateUser({ username: 'alice_new' })}>
                rename
            </button>
            <button type="button" onClick={() => auth.logoutEverywhere()}>
                revoke-all
            </button>
        </div>
    )
}

function renderAuth(initialRoute = '/songs') {
    const events = userEvent.setup()
    const result = render(
        <MemoryRouter initialEntries={[initialRoute]}>
            <AuthProvider>
                <Routes>
                    <Route path="*" element={<AuthHarness />} />
                </Routes>
            </AuthProvider>
        </MemoryRouter>,
    )
    return { ...result, events }
}

describe('AuthContext', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        bootstrapSession.mockReset()
        refreshSession.mockReset()
        clearAccessToken.mockReset()
        clearLegacyStorage.mockReset()
        setAccessToken.mockReset()
        expectsSession.mockReset().mockReturnValue(false)
    })

    it('시작할 때 레거시 저장소를 비우고 쿠키 세션 복구 성공 시 인증 상태가 됨', async () => {
        bootstrapSession.mockResolvedValueOnce({ user: { id: 1, username: 'wave' } })

        renderAuth()

        expect(clearLegacyStorage).toHaveBeenCalledTimes(1)
        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))
        expect(screen.getByTestId('user')).toHaveTextContent('wave')
    })

    it('쿠키 세션 복구를 서버가 거절하면 비로그인 상태로 정리', async () => {
        bootstrapSession.mockRejectedValueOnce(rejected(401))

        renderAuth()

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
        expect(screen.getByTestId('user')).toHaveTextContent('none')
    })

    it.each([
        ['만료', rejected(401)],
        ['이용 정지', rejected(403, 'ACCOUNT_SUSPENDED')],
    ])('닫아 둔 사이 세션이 끝났으면(%s) 앞 사람의 최근 검색·홈 탭·이메일 안내 숨김을 지움', async (_, error) => {
        leaveTraces()
        expectsSession.mockReturnValue(true)
        bootstrapSession.mockRejectedValueOnce(error)

        renderAuth()

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
        expect(traces()).toEqual([])
    })

    it('로그인한 적 없는 기기는 복구가 거절돼도 최근 검색을 지우지 않음', async () => {
        localStorage.setItem('wavespace.recentSearches', JSON.stringify(['아이유']))
        bootstrapSession.mockRejectedValueOnce(rejected(401))

        renderAuth()

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
        expect(traces()).toEqual(['wavespace.recentSearches'])
    })

    it('서버에 닿지 못했거나 세션이 남아 있을 수 있는 거절(요청 횟수 제한)이면 기록을 지우지 않음', async () => {
        leaveTraces()
        expectsSession.mockReturnValue(true)
        bootstrapSession.mockRejectedValueOnce(rejected(503))

        const offline = renderAuth()
        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('offline'))
        expect(traces()).toHaveLength(3)
        offline.unmount()

        bootstrapSession.mockRejectedValueOnce(rejected(429))
        renderAuth()
        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
        expect(traces()).toHaveLength(3)
    })

    it('서버에 닿지 못하면 비로그인으로 확정하지 않고 다시 시도해 세션을 복구', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        try {
            bootstrapSession
                .mockRejectedValueOnce(new Error('Network Error'))
                .mockResolvedValueOnce({ user: { id: 1, username: 'wave' } })

            renderAuth()

            await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('offline'))
            await act(async () => { vi.advanceTimersByTime(3000) })
            await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))
            expect(bootstrapSession).toHaveBeenCalledTimes(2)
        } finally {
            vi.useRealTimers()
        }
    })

    it('연결이 돌아오면 기다리지 않고 바로 다시 시도', async () => {
        bootstrapSession
            .mockRejectedValueOnce(rejected(503))
            .mockResolvedValueOnce({ user: { id: 1, username: 'wave' } })

        renderAuth()

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('offline'))
        act(() => { window.dispatchEvent(new Event('online')) })
        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))
    })

    it('로그아웃하면 이 기기에 남은 최근 검색·게시판 정렬·스크롤 위치·재인증 기록·홈 탭·인증 메일 대기·이메일 안내 숨김을 지우고 세션 정리 알림을 보냄', async () => {
        bootstrapSession.mockResolvedValueOnce({ user: { id: 1, username: 'wave' } })
        api.post.mockResolvedValueOnce({})
        localStorage.setItem('wavespace.recentSearches', JSON.stringify(['아이유']))
        localStorage.setItem('mb-player-volume', '0.4')
        localStorage.setItem('wavespace_home_tab', 'friends')
        localStorage.setItem('wavespace_email_banner_hidden_until', String(Date.now() + 60000))
        sessionStorage.setItem('board_sort', 'popular')
        sessionStorage.setItem('mb-scroll-positions', JSON.stringify({ a: 120 }))
        sessionStorage.setItem('wavespace.reauthSection', 'password')
        sessionStorage.setItem('wavespace_verify_mail_wait_until', String(Date.now() + 60000))
        const cleared = vi.fn()
        window.addEventListener('auth:session-cleared', cleared)
        const { events } = renderAuth()
        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))

        await events.click(screen.getByRole('button', { name: 'logout' }))

        expect(localStorage.getItem('wavespace.recentSearches')).toBeNull()
        expect(sessionStorage.getItem('board_sort')).toBeNull()
        expect(sessionStorage.getItem('mb-scroll-positions')).toBeNull()
        expect(sessionStorage.getItem('wavespace.reauthSection')).toBeNull()
        expect(localStorage.getItem('wavespace_home_tab')).toBeNull()
        expect(sessionStorage.getItem('wavespace_verify_mail_wait_until')).toBeNull()
        expect(localStorage.getItem('wavespace_email_banner_hidden_until')).toBeNull()
        expect(localStorage.getItem('mb-player-volume')).toBe('0.4')
        expect(cleared).toHaveBeenCalledTimes(1)
        window.removeEventListener('auth:session-cleared', cleared)
    })

    it('login은 토큰 저장 후 인증 상태를 채우고, logout은 서버 실패와 무관하게 로컬 세션을 비움', async () => {
        bootstrapSession.mockRejectedValueOnce(rejected(401))
        api.post.mockRejectedValueOnce(new Error('network'))
        const { events } = renderAuth()

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))

        await events.click(screen.getByRole('button', { name: 'login' }))
        expect(setAccessToken).toHaveBeenCalledWith('tok-1', 900)
        expect(screen.getByTestId('status')).toHaveTextContent('authenticated')
        expect(screen.getByTestId('user')).toHaveTextContent('alice')

        await events.click(screen.getByRole('button', { name: 'rename' }))
        expect(screen.getByTestId('user')).toHaveTextContent('alice_new')

        await events.click(screen.getByRole('button', { name: 'logout' }))
        expect(clearAccessToken).toHaveBeenCalled()
        expect(api.post).toHaveBeenCalledWith('/api/auth/logout')
        expect(screen.getByTestId('status')).toHaveTextContent('anonymous')
        expect(screen.getByTestId('notice')).toHaveTextContent('직접 로그아웃했습니다')
    })

    it('세션 만료 이벤트를 받으면 세션을 비우고 로그인 화면으로 이동', async () => {
        bootstrapSession.mockResolvedValueOnce({ user: { id: 1, username: 'wave' } })
        renderAuth('/profile')

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))

        act(() => {
            window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
        })

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anonymous'))
        expect(clearAccessToken).toHaveBeenCalled()
        expect(screen.getByTestId('path')).toHaveTextContent('/login')
    })

    it('모든 기기 로그아웃은 서버 폐기 성공 뒤 세션을 비움', async () => {
        bootstrapSession.mockResolvedValueOnce({ user: { id: 1, username: 'wave' } })
        api.post.mockResolvedValueOnce({})
        const { events } = renderAuth()

        await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'))
        await events.click(screen.getByRole('button', { name: 'revoke-all' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/users/me/sessions/revoke-all'))
        expect(screen.getByTestId('status')).toHaveTextContent('anonymous')
    })
})
