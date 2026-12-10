import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import LoginPage from './LoginPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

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
        // 소셜 로그인 제공자 목록. 비어 있으면 아이디 로그인만 보임
        api.get.mockResolvedValue({ data: [] })
    })

    it('카드 위 로고와 카드 아래 가입 전환 링크는 문장 흐름 그대로 눌림 높이 44px', async () => {
        const { events, getLocation } = renderWithProviders(<LoginPage />, { route: '/login' })

        expect(screen.getByRole('link', { name: /홈$/ })).toHaveClass('flex', 'min-h-11')
        const signup = screen.getByRole('link', { name: '회원가입' })
        expect(signup).toHaveClass('inline-flex', 'min-h-11', 'items-center')
        expect(signup.parentElement).toHaveTextContent('계정이 없으십니까? 회원가입')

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

    it('온보딩을 마치지 않은 계정은 온보딩 첫 단계로 보냄', async () => {
        api.post.mockResolvedValue({ data: { accessToken: 'token', expiresIn: 900, user: { id: 2, username: 'new', onboardingCompleted: false } } })
        const { events, getLocation } = renderWithProviders(<LoginPage />, {
            route: { pathname: '/login', state: { from: { pathname: '/reviews' } } },
        })

        await submit(events)

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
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
