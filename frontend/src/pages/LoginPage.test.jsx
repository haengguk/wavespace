import { act, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import useSocialProviders from '../hooks/useSocialProviders'
import { renderWithProviders } from '../test/render'
import { loginMessage, loginPromptState } from '../utils/loginPrompt'
import { readResume } from '../utils/resumeRating'
import LoginPage from './LoginPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() }, apiOrigin: 'http://api.test' }))
vi.mock('../hooks/useSocialProviders', () => ({ default: vi.fn(() => []) }))

const httpError = (status, extra = {}) => ({ response: { status, data: {}, headers: {}, ...extra } })

async function submit(events, username = 'listener', password = 'secret-pass') {
    await events.type(screen.getByLabelText('아이디 또는 이메일'), username)
    await events.type(screen.getByLabelText('비밀번호'), password)
    await events.click(screen.getByRole('button', { name: '로그인' }))
}

describe('LoginPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        // 비어 있으면 아이디 로그인만 보임
        useSocialProviders.mockReturnValue([])
    })

    it('로고는 전역 머리에만 두고, 아래 가입 전환 링크는 문장 흐름 그대로 눌림 높이 44px', async () => {
        const { events, getLocation } = renderWithProviders(<LoginPage />, { route: '/login' })

        expect(screen.queryByRole('link', { name: /홈$/ })).toBeNull()
        const signup = screen.getByRole('link', { name: '회원가입' })
        expect(signup).toHaveClass('inline-flex', 'min-h-11', 'items-center')
        expect(signup.parentElement).toHaveTextContent('아직 계정이 없으신가요? 회원가입')

        await events.click(signup)
        expect(getLocation().pathname).toBe('/signup')
    })

    it('아이디나 비밀번호가 틀리면 어느 쪽인지 밝히지 않고 알림', async () => {
        api.post.mockRejectedValue(httpError(401))
        const { events, auth } = renderWithProviders(<LoginPage />, { route: '/login' })

        await submit(events)

        expect(await screen.findByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.')
        expect(auth.login).not.toHaveBeenCalled()
    })

    it('빈 칸으로 제출하면 요청 없이 칸 아래에 알리고 첫 빈 칸으로 보내며, 입력한 칸의 오류만 지움', async () => {
        const { events } = renderWithProviders(<LoginPage />, { route: '/login' })
        const loginId = screen.getByLabelText('아이디 또는 이메일')
        const password = screen.getByLabelText('비밀번호')
        // 브라우저 기본 말풍선 대신 화면의 오류 문구 사용
        expect(loginId.form.noValidate).toBe(true)

        // 칸을 지나가기만 해서는 나무라지 않음
        await events.click(loginId)
        await events.click(password)
        await events.tab()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(loginId).not.toHaveAttribute('aria-describedby')

        await events.click(screen.getByRole('button', { name: '로그인' }))
        expect(api.post).not.toHaveBeenCalled()
        expect(loginId).toHaveFocus()
        expect(loginId).toBeInvalid()
        expect(loginId).toHaveAccessibleDescription('아이디 또는 이메일을 입력해 주세요.')
        expect(password).toBeInvalid()
        expect(password).toHaveAccessibleDescription('비밀번호를 입력해 주세요.')

        await events.type(loginId, 'listener')
        expect(loginId).toHaveAttribute('aria-invalid', 'false')
        expect(loginId).not.toHaveAttribute('aria-describedby')
        expect(password).toHaveAttribute('aria-invalid', 'true')

        await events.keyboard('{Enter}')
        expect(api.post).not.toHaveBeenCalled()
        expect(password).toHaveFocus()
    })

    it('브라우저가 이벤트 없이 채운 값도 빈 칸으로 보지 않고 그대로 보냄', async () => {
        api.post.mockRejectedValue(httpError(401))
        const { events } = renderWithProviders(<LoginPage />, { route: '/login' })
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setValue.call(screen.getByLabelText('아이디 또는 이메일'), 'listener')
        setValue.call(screen.getByLabelText('비밀번호'), 'secret-pass')

        await events.click(screen.getByRole('button', { name: '로그인' }))

        expect(api.post).toHaveBeenCalledWith('/api/auth/login', { loginId: 'listener', password: 'secret-pass' })
        expect(await screen.findByRole('alert')).toHaveTextContent('아이디 또는 비밀번호가 올바르지 않습니다.')
        expect(screen.getByLabelText('아이디 또는 이메일')).toHaveValue('listener')
        expect(screen.getByLabelText('비밀번호')).toHaveValue('secret-pass')
    })

    it('시도가 많아 잠기면(429) 기다릴 시간을 알림', async () => {
        api.post.mockRejectedValue(httpError(429, { headers: { 'retry-after': '120' } }))
        const { events } = renderWithProviders(<LoginPage />, { route: '/login' })

        await submit(events)

        expect(await screen.findByRole('alert')).toHaveTextContent('로그인 시도가 너무 많습니다. 2분 뒤에 다시 시도해 주세요.')
    })

    it('성공하면 원래 가려던 주소로 돌아감', async () => {
        const auth = { accessToken: 'token', expiresIn: 900, user: { id: 1, username: 'listener', onboardingCompleted: true } }
        api.post.mockResolvedValue({ data: auth })
        const from = { pathname: '/reviews', search: '?order=latest', hash: '' }
        const { events, auth: context, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: { from } },
        })

        await submit(events)

        expect(api.post).toHaveBeenCalledWith('/api/auth/login', { loginId: 'listener', password: 'secret-pass' })
        expect(context.login).toHaveBeenCalledWith(auth)
        await vi.waitFor(() => expect(getLocation().pathname).toBe('/reviews'))
        expect(getLocation().search).toBe('?order=latest')
    })

    it('평가하려다 왔으면 무엇을 이어서 하는지 보이고, 로그인하면 고른 별점을 돌아갈 화면에 넘김', async () => {
        useSocialProviders.mockReturnValue(['google'])
        api.post.mockResolvedValue({ data: { accessToken: 'token', expiresIn: 900, user: { id: 1, username: 'listener', onboardingCompleted: true } } })
        const { events, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: {
                from: { pathname: '/songs/1001', search: '', hash: '', state: { backLabel: '순위' } },
                resume: { title: 'Karma Police', cover: null, rating: 4.5 },
            } },
        })

        expect(screen.getByText('Karma Police')).toBeInTheDocument()
        expect(screen.getByText('로그인하면 4.5점 평가를 이어서 할 수 있습니다.')).toBeInTheDocument()
        // 페이지를 떠나는 소셜 로그인은 돌아올 주소에 별점을 실음
        expect(new URL(screen.getByRole('link', { name: '구글 로그인' }).href).searchParams.get('redirect')).toBe('/songs/1001?rate=4.5')

        await submit(events)
        await vi.waitFor(() => expect(getLocation().pathname).toBe('/songs/1001'))
        expect(getLocation().state).toEqual({ backLabel: '순위', resumeRating: 4.5 })
    })

    it('다른 동작을 하려다 왔으면 대상과 이유를 보이고, 로그인하면 이어 할 값 없이 보던 화면으로만 돌아감', async () => {
        useSocialProviders.mockReturnValue(['google'])
        api.post.mockResolvedValue({ data: { accessToken: 'token', expiresIn: 900, user: { id: 1, username: 'listener', onboardingCompleted: true } } })
        const from = { pathname: '/songs/1001', search: '?tab=reviews', hash: '', state: { backLabel: '순위' } }
        const { events, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: loginPromptState(from, { title: 'Karma Police', cover: null }, loginMessage.like('이 곡')) },
        })

        expect(screen.getByText('Karma Police')).toBeInTheDocument()
        expect(screen.getByText('로그인하면 이 곡에 좋아요를 남길 수 있습니다.')).toBeInTheDocument()
        expect(new URL(screen.getByRole('link', { name: '구글 로그인' }).href).searchParams.get('redirect')).toBe('/songs/1001?tab=reviews')

        await submit(events)
        await vi.waitFor(() => expect(getLocation().pathname).toBe('/songs/1001'))
        expect(getLocation().search).toBe('?tab=reviews')
        expect(readResume(getLocation())).toBeNull()
    })

    it('팔로우하려다 왔으면 회원의 얼굴과 함께 누구를 팔로우하려 했는지 안내', () => {
        const from = { pathname: '/users/7', search: '', hash: '' }
        const { container } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: loginPromptState(from, { member: { username: 'noonbit', avatarPath: null } }, loginMessage.follow('noonbit')) },
        })

        expect(screen.getByText('로그인하면 noonbit님을 팔로우할 수 있습니다.')).toBeInTheDocument()
        // 사진이 없는 회원은 기본 그림
        expect(container.querySelector('svg[viewBox="0 0 64 64"]')).not.toBeNull()
    })

    it('별점 없이 평가 단추로 왔으면 별점 없이 안내하고, 다른 일로 왔으면 안내 줄이 없음', () => {
        const from = { pathname: '/songs/1001', search: '', hash: '' }
        const { unmount } = renderWithProviders(<LoginPage />, { route: { pathname: '/login', state: { from, resume: { title: 'Karma Police', rating: 0 } } } })
        expect(screen.getByText('로그인하면 평가를 이어서 할 수 있습니다.')).toBeInTheDocument()
        unmount()

        renderWithProviders(<LoginPage />, { route: { pathname: '/login', state: { from } } })
        expect(screen.queryByText(/이어서 할 수 있습니다/)).toBeNull()
    })

    it('온보딩을 마치지 않은 계정은 온보딩 첫 단계로 보냄', async () => {
        api.post.mockResolvedValue({ data: { accessToken: 'token', expiresIn: 900, user: { id: 2, username: 'new', onboardingCompleted: false } } })
        const { events, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: { from: { pathname: '/reviews' } } },
        })

        await submit(events)

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
        expect(getLocation().state).toEqual({ returnTo: '/reviews' })
    })

    // 다음 화면을 받는 동안 남아 있는 로그인 화면이 원래 목적지로 다시 보내면 온보딩이 덮임
    it('로그인에 성공하면 화면을 떠날 때까지 진행 상태를 유지', async () => {
        api.post.mockResolvedValue({ data: { accessToken: 'token', expiresIn: 900, user: { id: 2, username: 'new', onboardingCompleted: false } } })
        const { events, getLocation } = renderWithProviders(<LoginPage />, { route: '/login' })

        await submit(events)

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
        await act(async () => {})
        expect(document.querySelector('form button[type="submit"]')).toBeDisabled()
    })

    it('평가하려다 로그인했는데 온보딩이 먼저면 고른 별점까지 돌아올 주소에 담음', async () => {
        api.post.mockResolvedValue({ data: { accessToken: 'token', expiresIn: 900, user: { id: 2, username: 'new', onboardingCompleted: false } } })
        const { events, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: { from: { pathname: '/songs/7' }, resume: { title: '밤편지', cover: null, rating: 4 } } },
        })

        await submit(events)

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
        expect(getLocation().state).toEqual({ returnTo: '/songs/7?rate=4' })
    })

    it('비밀번호를 보이게 바꿔도 같은 값으로 로그인', async () => {
        api.post.mockRejectedValue(httpError(401))
        const { events } = renderWithProviders(<LoginPage />, { route: '/login' })

        await events.type(screen.getByLabelText('비밀번호'), 'secret-pass')
        await events.click(screen.getByRole('button', { name: '비밀번호 보기' }))
        expect(screen.getByLabelText('비밀번호')).toHaveAttribute('type', 'text')
        await events.type(screen.getByLabelText('아이디 또는 이메일'), 'listener')
        await events.click(screen.getByRole('button', { name: '로그인' }))

        expect(api.post).toHaveBeenCalledWith('/api/auth/login', { loginId: 'listener', password: 'secret-pass' })
    })

    it('이메일 인증 전 계정은 온보딩보다 먼저 인증 대기 화면으로 보냄', async () => {
        api.post.mockResolvedValue({ data: {
            accessToken: 'token',
            expiresIn: 900,
            user: { id: 3, username: 'pending', onboardingCompleted: false, emailVerificationPending: true },
        } })
        const { events, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: { from: { pathname: '/reviews' } } },
        })

        await submit(events)

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/verify-email/pending'))
    })
})
