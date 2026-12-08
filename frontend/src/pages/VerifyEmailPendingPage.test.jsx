import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import VerifyEmailPendingPage from './VerifyEmailPendingPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))

const httpError = (status, data = {}) => ({ response: { status, data, headers: {} } })

const pendingUser = (overrides = {}) => ({
    id: 1,
    username: 'listener',
    email: 'fan@mail.test',
    emailVerified: false,
    emailVerificationPending: true,
    onboardingCompleted: false,
    hasPassword: true,
    ...overrides,
})

const render = (user, auth) => renderWithProviders(<VerifyEmailPendingPage />, {
    route: '/verify-email/pending',
    user,
    auth,
})

describe('VerifyEmailPendingPage', () => {
    beforeEach(() => {
        api.post.mockReset()
        api.put.mockReset()
    })

    it('보낸 주소를 보여 주고 인증 메일을 다시 보냄', async () => {
        api.post.mockResolvedValue({ data: null })
        const { events } = render(pendingUser())

        expect(screen.getByRole('heading', { name: '메일함을 확인해 주세요' })).toBeInTheDocument()
        expect(screen.getByText('fan@mail.test')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(api.post).toHaveBeenCalledWith('/api/users/me/email/verification')
        expect(await screen.findByText('인증 메일을 다시 보냈습니다.')).toBeInTheDocument()
    })

    it('재발송 한도를 넘으면 기다릴 시간을 알림', async () => {
        api.post.mockRejectedValue({ response: { status: 429, data: {}, headers: { 'retry-after': '60' } } })
        const { events } = render(pendingUser())

        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('1분 뒤에 다시 시도해 주세요.')
    })

    it('확인했는데 아직 인증 전이면 그대로 머물며 알림', async () => {
        const { events, auth, getLocation } = render(pendingUser(), {
            reloadUser: vi.fn().mockResolvedValue({ emailVerificationPending: true }),
        })

        await events.click(screen.getByRole('button', { name: '확인하기' }))

        expect(auth.reloadUser).toHaveBeenCalled()
        expect(await screen.findByText('아직 인증되지 않았습니다. 메일의 버튼을 눌렀는지 확인해 주세요.')).toBeInTheDocument()
        expect(getLocation().pathname).toBe('/verify-email/pending')
    })

    it('인증된 계정은 온보딩 첫 단계로 보냄', async () => {
        const { getLocation } = render(pendingUser({ emailVerified: true, emailVerificationPending: false }))

        await vi.waitFor(() => expect(getLocation().pathname).toBe('/welcome/1'))
    })

    it('주소를 바꾸면 새 주소로 인증 메일을 보내고 사용자 정보를 다시 읽음', async () => {
        api.put.mockResolvedValue({ data: null })
        const { events, auth } = render(pendingUser(), { reloadUser: vi.fn().mockResolvedValue({}) })

        await events.click(screen.getByRole('button', { name: '이메일 주소 바꾸기' }))
        await events.type(screen.getByLabelText('새 이메일'), 'new@mail.test')
        await events.type(screen.getByLabelText('현재 비밀번호'), 'secret-pass')
        await events.click(screen.getByRole('button', { name: '이 주소로 보내기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/email', {
            email: 'new@mail.test',
            currentPassword: 'secret-pass',
        })
        expect(auth.reloadUser).toHaveBeenCalled()
        expect(await screen.findByText('new@mail.test로 인증 메일을 보냈습니다.')).toBeInTheDocument()
        expect(screen.queryByLabelText('새 이메일')).not.toBeInTheDocument()
    })

    it('비밀번호가 틀리면 폼 아래에 알리고 비밀번호 칸으로 초점을 옮김', async () => {
        api.put.mockRejectedValue(httpError(400, { message: '현재 비밀번호가 일치하지 않습니다.' }))
        const { events } = render(pendingUser())

        await events.click(screen.getByRole('button', { name: '이메일 주소 바꾸기' }))
        await events.type(screen.getByLabelText('새 이메일'), 'new@mail.test')
        await events.type(screen.getByLabelText('현재 비밀번호'), 'wrong-pass')
        await events.click(screen.getByRole('button', { name: '이 주소로 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('현재 비밀번호가 일치하지 않습니다.')
        expect(screen.getByLabelText('현재 비밀번호')).toHaveFocus()
    })

    it('이메일이 없는 예전 계정은 등록 폼부터 보여 줌', () => {
        render(pendingUser({ email: null }))

        expect(screen.getByRole('heading', { name: '이메일을 등록해 주세요' })).toBeInTheDocument()
        expect(screen.getByLabelText('이메일')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '인증 메일 받기' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '인증 메일 다시 보내기' })).not.toBeInTheDocument()
    })

    it('다른 계정으로 로그인하면 로그아웃하고 로그인 화면으로 감', async () => {
        const { events, auth, getLocation } = render(pendingUser())

        await events.click(screen.getByRole('button', { name: '다른 계정으로 로그인' }))

        expect(auth.logout).toHaveBeenCalled()
        await vi.waitFor(() => expect(getLocation().pathname).toBe('/login'))
    })
})
