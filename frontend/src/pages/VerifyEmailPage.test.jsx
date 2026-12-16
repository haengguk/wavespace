import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import VerifyEmailPage from './VerifyEmailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const httpError = (status, extra = {}) => ({ response: { status, data: {}, headers: {}, ...extra } })
const networkError = () => ({ message: 'Network Error' })

const member = { id: 1, username: 'listener', email: 'fan@mail.test', emailVerified: false, emailVerificationPending: true, onboardingCompleted: true }

const render = (user = null) => renderWithProviders(<VerifyEmailPage />, { route: '/verify-email?token=abc123', user })

describe('VerifyEmailPage', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('서버 오류(5xx)면 같은 링크로 다시 시도할 수 있고 성공하면 완료 화면으로 바뀜', async () => {
        api.post.mockRejectedValueOnce(httpError(503)).mockResolvedValueOnce({ data: null })
        const { events } = render(member)

        expect(await screen.findByRole('heading', { name: '인증하지 못했습니다' })).toBeInTheDocument()
        expect(screen.getByRole('alert')).toHaveTextContent('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await screen.findByRole('heading', { name: '이메일 인증을 마쳤습니다' })).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledTimes(2)
        expect(api.post).toHaveBeenNthCalledWith(2, '/api/auth/email/verify', { token: 'abc123' })
    })

    it('연결이 끊겼다면 다시 시도가 또 실패했을 때 그 사실을 새로 알림', async () => {
        api.post.mockRejectedValue(networkError())
        const { events } = render()

        await events.click(await screen.findByRole('button', { name: '다시 시도' }))

        expect(await screen.findByText(/다시 시도했지만 서버에 연결하지 못했습니다/)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled()
        expect(screen.getByRole('link', { name: '홈으로' })).toBeInTheDocument()
    })

    it.each([400, 404])('만료·사용된 링크(%i)에는 다시 시도를 보여 주지 않음', async (status) => {
        api.post.mockRejectedValue(httpError(status))
        render(member)

        expect(await screen.findByRole('heading', { name: '인증 링크를 사용할 수 없습니다' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
    })

    it('링크를 쓸 수 없을 때 인증 메일을 다시 받으면 60초 동안 다시 보내기를 막음', async () => {
        api.post.mockRejectedValueOnce(httpError(400)).mockResolvedValueOnce({ data: null })
        const { events } = render(member)

        await events.click(await screen.findByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(await screen.findByText('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '인증 메일 다시 보내기' })).toBeDisabled()
        expect(document.getElementById('verify-mail-wait')).toHaveTextContent('60초 뒤에 다시 보낼 수 있습니다.')
    })
})

describe('VerifyEmailPage 인증을 마친 뒤', () => {
    const signingUp = { ...member, onboardingCompleted: false }
    let signupTab

    beforeEach(() => {
        api.post.mockReset()
        api.post.mockResolvedValue({ data: null })
        signupTab = new BroadcastChannel('auth')
    })

    afterEach(() => signupTab.close())

    it('가입하던 창이 답하면 시작 단추 없이 그 창으로 돌아가라고 안내', async () => {
        signupTab.addEventListener('message', (event) => {
            if (event.data.type === 'email-verified') signupTab.postMessage({ type: 'email-verified-seen' })
        })
        render(signingUp)

        expect(await screen.findByText('가입하던 창으로 돌아가 이어서 시작해 주세요. 이 창은 닫아도 됩니다.')).toBeInTheDocument()
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('답이 없으면 이 창에서 시작할 수 있고, 열려 있을지 모르는 창도 함께 안내', async () => {
        render(signingUp)

        expect(await screen.findByRole('link', { name: '시작하기' })).toHaveAttribute('href', '/welcome/1')
        expect(screen.getByText(/Wavespace를 쓰던 창이 열려 있으면 그 창으로 돌아가 주세요\./)).toBeInTheDocument()
    })

    it('로그인하지 않은 기기에서 열었으면 로그인 단추와 창 안내', async () => {
        render()

        expect(await screen.findByRole('link', { name: '로그인하기' })).toBeInTheDocument()
        expect(screen.getByText(/Wavespace를 쓰던 창이 열려 있으면/)).toBeInTheDocument()
    })

    it('이미 온보딩을 마친 회원은 홈으로 가는 단추만', async () => {
        render(member)

        expect(await screen.findByRole('link', { name: '홈으로' })).toBeInTheDocument()
        expect(screen.queryByText(/창이 열려 있으면/)).toBeNull()
    })
})
