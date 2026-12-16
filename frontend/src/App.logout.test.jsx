import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api, { bootstrapSession } from './api/axios'
import { AdminRoute, HomeRoute, ProtectedRoute } from './App'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/authState'
import { AUTH_EXPIRED_EVENT } from './utils/authChannel'

vi.mock('./api/axios', () => ({
    default: { get: vi.fn(), post: vi.fn() },
    bootstrapSession: vi.fn(),
    refreshSession: vi.fn(),
}))
vi.mock('./pages/BrandLandingPage', () => ({ default: () => <h1>랜딩</h1> }))
vi.mock('./pages/Dashboard', () => ({ default: () => <h1>대시보드</h1> }))
vi.mock('./pages/NotFoundPage', () => ({ default: () => <h1>페이지를 찾을 수 없습니다</h1> }))

const visited = []

function Probe() {
    const { pathname } = useLocation()
    const { logoutToHome, logoutEverywhere } = useAuth()
    if (visited.at(-1) !== pathname) visited.push(pathname)
    return (
        <>
            <button type="button" onClick={logoutToHome}>로그아웃</button>
            <button type="button" onClick={logoutEverywhere}>모든 기기에서 로그아웃</button>
        </>
    )
}

const openAs = async (route, role, heading) => {
    visited.length = 0
    bootstrapSession.mockResolvedValue({ user: { id: 1, username: 'wave', role } })
    render(
        <MemoryRouter initialEntries={[route]}>
            <AuthProvider>
                <Probe />
                <Suspense fallback={<p>받는 중</p>}>
                    <Routes>
                        <Route path="/" element={<HomeRoute />} />
                        <Route path="/login" element={<h1>로그인</h1>} />
                        <Route path="/songs" element={<h1>음악 찾기</h1>} />
                        <Route path="/profile" element={<ProtectedRoute><h1>내 프로필</h1></ProtectedRoute>} />
                        <Route path="/admin" element={<AdminRoute><h1>관리</h1></AdminRoute>} />
                    </Routes>
                </Suspense>
            </AuthProvider>
        </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
}

// 잠깐이라도 그려진 제목까지 모음
const recordHeadings = () => {
    const seen = []
    const observer = new MutationObserver(() => {
        const text = document.querySelector('h1')?.textContent
        if (text && seen.at(-1) !== text) seen.push(text)
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    return { seen, stop: () => observer.disconnect() }
}

describe('로그아웃 뒤 화면', () => {
    beforeEach(() => {
        api.post.mockResolvedValue({})
    })

    it.each([
        ['공개 화면', '/songs', 'USER', '음악 찾기'],
        ['로그인이 필요한 화면', '/profile', 'USER', '내 프로필'],
        ['관리 화면', '/admin', 'ADMIN', '관리'],
    ])('%s에서 로그아웃하면 로그인 화면·404를 거치지 않고 랜딩', async (_, route, role, heading) => {
        await openAs(route, role, heading)
        const { seen, stop } = recordHeadings()

        await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

        expect(await screen.findByRole('heading', { name: '랜딩' })).toBeInTheDocument()
        stop()
        expect(seen).toEqual(['랜딩'])
        expect(visited).toEqual([route, '/'])
    })

    it('서버 응답이 늦어도 화면은 기다리지 않고 랜딩', async () => {
        await openAs('/profile', 'USER', '내 프로필')
        api.post.mockReturnValue(new Promise(() => {}))

        await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

        expect(await screen.findByRole('heading', { name: '랜딩' })).toBeInTheDocument()
    })

    it('모든 기기 로그아웃도 랜딩', async () => {
        await openAs('/profile', 'USER', '내 프로필')

        await userEvent.click(screen.getByRole('button', { name: '모든 기기에서 로그아웃' }))

        expect(await screen.findByRole('heading', { name: '랜딩' })).toBeInTheDocument()
        expect(visited).toEqual(['/profile', '/'])
    })

    it('관리 화면을 보던 중 세션이 끝나면 404 대신 로그인 화면', async () => {
        await openAs('/admin', 'ADMIN', '관리')
        const { seen, stop } = recordHeadings()

        act(() => { window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT)) })

        expect(await screen.findByRole('heading', { name: '로그인' })).toBeInTheDocument()
        stop()
        expect(seen).toEqual(['로그인'])
    })

    it('관리자가 아니면 로그인 여부와 상관없이 404', async () => {
        await openAs('/admin', 'USER', '페이지를 찾을 수 없습니다')
        await waitFor(() => expect(visited).toEqual(['/admin']))
    })
})
