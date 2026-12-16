import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthContext } from '../context/authState'
import { ToastProvider } from '../context/ToastProvider'

function LocationProbe({ onChange }) {
    onChange(useLocation())
    return null
}

/**
 * 라우터·인증·토스트를 갖춘 렌더링.
 * - route: 시작 주소. path를 주면 그 경로 패턴으로 감싸 useParams 사용 가능
 * - user: 로그인한 회원 요약. 없으면 비로그인
 * - auth: 인증 값 일부 덮어쓰기(예: { status: 'loading', loading: true })
 * - userEventOptions: 가짜 타이머를 쓸 때 { advanceTimers: vi.advanceTimersByTime }
 */
export function renderWithProviders(ui, {
    route = '/',
    path,
    user = null,
    auth: authOverrides,
    userEventOptions,
    ...renderOptions
} = {}) {
    // 인증 제공자는 시작할 때 세션 복구 요청을 보내므로 값만 직접 주입
    const auth = {
        user,
        status: user ? 'authenticated' : 'anonymous',
        notice: null,
        loading: false,
        login: vi.fn(),
        logout: vi.fn(),
        logoutToHome: vi.fn(),
        logoutEverywhere: vi.fn(),
        updateUser: vi.fn(),
        reloadUser: vi.fn(),
        retrySession: vi.fn(),
        ...authOverrides,
    }

    let location = null
    const events = userEvent.setup(userEventOptions)

    const content = path ? (
        <Routes>
            <Route path={path} element={ui} />
        </Routes>
    ) : ui

    const result = render(
        <MemoryRouter initialEntries={[route]}>
            <AuthContext.Provider value={auth}>
                <ToastProvider>
                    {content}
                    <LocationProbe onChange={(next) => { location = next }} />
                </ToastProvider>
            </AuthContext.Provider>
        </MemoryRouter>,
        renderOptions,
    )

    return {
        ...result,
        auth,
        events,
        // 주소 ↔ 필터 왕복 검사용 현재 위치
        getLocation: () => location,
    }
}
