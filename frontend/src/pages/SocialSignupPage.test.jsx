import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import SocialSignupPage from './SocialSignupPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const AGREEMENTS_ERROR = '필수 약관에 모두 동의해 주세요.'

describe('SocialSignupPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.get.mockImplementation((url) => Promise.resolve(url === '/api/auth/social/pending'
            ? { data: { provider: 'kakao', email: 'fan@mail.test' } }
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

        // 제공자 이름이나 메일 주소가 그대로 공개 이름이 되지 않도록 빈칸으로 시작
        const username = await screen.findByLabelText('사용자 이름')
        expect(username).toHaveValue('')
        await events.type(username, '파도타기')
        await events.click(screen.getByLabelText('모두 동의'))
        await events.click(screen.getByRole('button', { name: '가입하기' }))

        expect(api.post).toHaveBeenCalledWith('/api/auth/social/signup', expect.objectContaining({ username: '파도타기' }))
        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
        expect(auth.login).toHaveBeenCalled()
        expect(Number(sessionStorage.getItem('wavespace_verify_mail_wait_until'))).toBeGreaterThan(Date.now())
    })

    it('필수 약관 오류는 체크하는 동안이 아니라 약관 묶음을 떠난 뒤에 보이고, 모두 동의하면 사라짐', async () => {
        const { events } = renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })
        const heading = await screen.findByRole('heading', { name: '카카오 계정으로 가입' })
        const terms = screen.getByLabelText(/이용약관에 동의/)

        await events.click(terms)
        expect(screen.queryByText(AGREEMENTS_ERROR)).not.toBeInTheDocument()

        await events.click(heading)
        expect(await screen.findByText(AGREEMENTS_ERROR)).toBeInTheDocument()

        await events.click(screen.getByLabelText('모두 동의'))
        expect(screen.queryByText(AGREEMENTS_ERROR)).not.toBeInTheDocument()
        // 다 채운 뒤 다시 꺼도 떠나기 전에는 알리지 않음
        await events.click(terms)
        expect(screen.queryByText(AGREEMENTS_ERROR)).not.toBeInTheDocument()
    })

    it('이름을 정하지 않고 제출하면 안내를 그대로 두고 오류를 아래에 보이며, 약관 오류도 함께 알림', async () => {
        const { events } = renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })
        const username = await screen.findByLabelText('사용자 이름')

        await events.click(screen.getByRole('button', { name: '가입하기' }))

        expect(api.post).not.toHaveBeenCalled()
        expect(username).toHaveFocus()
        expect(username).toHaveAccessibleDescription(/2~20자의 한글.*사용자 이름을 입력해 주세요\./)
        expect(screen.getByText(AGREEMENTS_ERROR)).toBeInTheDocument()
    })

    it('제한 시간이 지나 가입 정보가 없으면 같은 시간을 들어 다시 시작하도록 안내', async () => {
        api.get.mockRejectedValue({ response: { status: 404, data: {}, headers: {} } })
        renderWithProviders(<SocialSignupPage />, { route: '/signup/social' })

        expect(await screen.findByRole('heading', { name: '가입 시간이 지났습니다' })).toBeInTheDocument()
        expect(screen.getByText(/10분 안에 가입을 마쳐야 합니다/)).toBeInTheDocument()
    })
})
