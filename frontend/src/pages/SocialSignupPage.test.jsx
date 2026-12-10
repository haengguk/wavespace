import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import SocialSignupPage from './SocialSignupPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

describe('SocialSignupPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve(url === '/api/auth/social/pending'
            ? { data: { provider: 'kakao', email: 'fan@mail.test', suggestedUsername: '파도타기' } }
            : { data: { available: true, reason: null, message: null } }))
    })

    it('가입을 시작할 때 서버 가입 제한 시간(10분)을 미리 알림', async () => {
        renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })

        expect(await screen.findByRole('heading', { name: '카카오 계정으로 가입' })).toBeInTheDocument()
        expect(screen.getByText(/계정 확인 뒤 10분 안에 가입을 마쳐 주세요/)).toHaveTextContent('시간이 지나면 로그인 화면에서 처음부터 다시 진행해야 합니다.')
    })

    it('로그인 화면으로 돌아가는 문장 속 링크도 눌림 높이 44px', async () => {
        renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })

        const back = await screen.findByRole('link', { name: '로그인 화면으로' })
        expect(back).toHaveClass('inline-flex', 'min-h-11', 'items-center')
        expect(back.parentElement).toHaveTextContent('다른 방법으로 계속하려면 로그인 화면으로')
    })

    it('미인증 이메일로 가입하면 인증 메일 재전송 대기를 시작하고 온보딩으로 감', async () => {
        api.post.mockResolvedValue({ data: {
            accessToken: 'token',
            expiresIn: 900,
            user: { id: 7, username: '파도타기', email: 'fan@mail.test', emailVerified: false, emailVerificationPending: true },
        } })
        const { events, auth, getLocation } = renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })

        await screen.findByRole('heading', { name: '카카오 계정으로 가입' })
        await events.click(screen.getByLabelText('모두 동의'))
        await events.click(screen.getByRole('button', { name: '가입하기' }))

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
        expect(auth.login).toHaveBeenCalled()
        expect(Number(sessionStorage.getItem('wavespace_verify_mail_wait_until'))).toBeGreaterThan(Date.now())
    })

    it('제한 시간이 지나 가입 정보가 없으면 같은 시간을 들어 다시 시작하도록 안내', async () => {
        api.get.mockRejectedValue({ response: { status: 404, data: {}, headers: {} } })
        renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })

        expect(await screen.findByRole('heading', { name: '가입 시간이 지났습니다' })).toBeInTheDocument()
        expect(screen.getByText(/10분 안에 가입을 마쳐야 합니다/)).toBeInTheDocument()
    })
})
