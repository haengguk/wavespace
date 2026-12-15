import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from './context/authState'
import { hideBootSplash } from './utils/bootSplash'
import { expectsSession, rememberSessionStatus } from './utils/sessionHint'
import { BootSplashRelease, HomeRoute, SessionHintRecorder } from './App'

vi.mock('./pages/BrandLandingPage', () => ({ default: () => <h1>랜딩</h1> }))
vi.mock('./pages/Dashboard', () => ({ default: () => <h1>대시보드</h1> }))
vi.mock('./utils/bootSplash', () => ({ hideBootSplash: vi.fn(), scheduleBootSplashFallback: vi.fn() }))
vi.mock('./utils/sessionHint', () => ({ expectsSession: vi.fn(), rememberSessionStatus: vi.fn() }))

const ALICE = { id: 1, username: 'alice' }
const AUTH = {
    loading: { status: 'loading', loading: true, user: null },
    anonymous: { status: 'anonymous', loading: false, user: null },
    offline: { status: 'offline', loading: false, user: null, retrySession: vi.fn() },
    authenticated: { status: 'authenticated', loading: false, user: ALICE },
}

// 세션 복구 전후를 같은 트리에서 바꿔 보기 위한 렌더. App처럼 Suspense 안에 시작 화면 해제를 둠
const tree = (auth, children) => (
    <MemoryRouter>
        <AuthContext.Provider value={auth}>
            <Suspense fallback={<p>조각 받는 중</p>}>
                <BootSplashRelease />
                {children}
            </Suspense>
            <SessionHintRecorder />
        </AuthContext.Provider>
    </MemoryRouter>
)

describe('첫 화면과 시작 화면 해제', () => {
    beforeEach(() => {
        expectsSession.mockReturnValue(false)
    })

    it('로그인 단서가 없으면 세션 복구를 기다리지 않고 랜딩을 그리며 시작 화면도 걷음', async () => {
        render(tree(AUTH.loading, <HomeRoute />))

        expect(await screen.findByRole('heading', { name: '랜딩' })).toBeInTheDocument()
        expect(hideBootSplash).toHaveBeenCalled()
    })

    it('로그인 단서가 있으면 세션 복구까지 시작 화면을 유지하고 랜딩을 그리지 않음', async () => {
        expectsSession.mockReturnValue(true)
        const { rerender } = render(tree(AUTH.loading, <HomeRoute />))

        expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '랜딩' })).toBeNull()
        expect(hideBootSplash).not.toHaveBeenCalled()

        rerender(tree(AUTH.authenticated, <HomeRoute />))

        expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '랜딩' })).toBeNull()
        expect(hideBootSplash).toHaveBeenCalled()
    })

    it('단서가 있어도 서버가 비로그인으로 확인하면 랜딩', async () => {
        expectsSession.mockReturnValue(true)
        const { rerender } = render(tree(AUTH.loading, <HomeRoute />))

        rerender(tree(AUTH.anonymous, <HomeRoute />))

        expect(await screen.findByRole('heading', { name: '랜딩' })).toBeInTheDocument()
        expect(hideBootSplash).toHaveBeenCalled()
    })

    it('단서가 있는데 서버에 닿지 못하면 랜딩 대신 연결 안내를 보이고, 다시 연결되면 대시보드', async () => {
        expectsSession.mockReturnValue(true)
        const { rerender } = render(tree(AUTH.offline, <HomeRoute />))

        expect(await screen.findByRole('heading', { name: '로그인 상태를 확인하지 못했습니다' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '랜딩' })).toBeNull()
        expect(hideBootSplash).toHaveBeenCalled()

        rerender(tree(AUTH.authenticated, <HomeRoute />))
        expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument()
    })

    it('단서가 없으면 서버에 닿지 못해도 랜딩', async () => {
        render(tree(AUTH.offline, <HomeRoute />))

        expect(await screen.findByRole('heading', { name: '랜딩' })).toBeInTheDocument()
    })

    it('공개 화면은 단서가 없으면 세션 복구 중에도 바로 시작 화면을 걷음', () => {
        render(tree(AUTH.loading, <h1>곡 찾기</h1>))

        expect(screen.getByRole('heading', { name: '곡 찾기' })).toBeInTheDocument()
        expect(hideBootSplash).toHaveBeenCalled()
    })

    it('공개 화면도 단서가 있으면 세션 복구까지 시작 화면 유지', () => {
        expectsSession.mockReturnValue(true)
        const { rerender } = render(tree(AUTH.loading, <h1>곡 찾기</h1>))

        expect(hideBootSplash).not.toHaveBeenCalled()

        rerender(tree(AUTH.anonymous, <h1>곡 찾기</h1>))
        expect(hideBootSplash).toHaveBeenCalled()
    })

    it('확정된 세션 상태를 다음 방문의 단서로 기록', () => {
        const { rerender } = render(tree(AUTH.loading, null))
        expect(rememberSessionStatus).toHaveBeenLastCalledWith('loading')

        rerender(tree(AUTH.authenticated, null))
        expect(rememberSessionStatus).toHaveBeenLastCalledWith('authenticated')
    })
})
