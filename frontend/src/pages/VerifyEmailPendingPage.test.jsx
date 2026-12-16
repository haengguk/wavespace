import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { startMailWait } from '../components/auth/verificationMailWait'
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

// 대기 안내: 눈에 보이는 초 단위 글자와 낭독기에 한 번만 읽히는 글자
const waitStatus = () => document.getElementById('pending-mail-wait')
const shownWait = () => waitStatus().querySelector('[aria-hidden="true"]')?.textContent ?? ''
const spokenWait = () => waitStatus().querySelector('.sr-only')?.textContent ?? ''

// 초 단위 갱신을 정확히 보려고 실제 시간이 흐르지 않는 가짜 시계 사용. userEvent는 내부 대기가 멈추므로 fireEvent로 누름
const tick = (ms) => act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
})

const press = (element) => act(async () => {
    fireEvent.click(element)
    await vi.advanceTimersByTimeAsync(0)
})

describe('VerifyEmailPendingPage', () => {
    beforeEach(() => {
        api.post.mockReset()
        api.put.mockReset()
    })

    it('다른 탭에서 인증을 마쳤다고 알리면 이 창이 이어받는다고 답함', async () => {
        const linkTab = new BroadcastChannel('auth')
        const heard = vi.fn()
        linkTab.addEventListener('message', (event) => heard(event.data.type))
        render(pendingUser())

        linkTab.postMessage({ type: 'email-verified' })

        await waitFor(() => expect(heard).toHaveBeenCalledWith('email-verified-seen'))
        linkTab.close()
    })

    it('보낸 주소와 최신 링크를 안내하고, 발송 한도는 다시 보낸 뒤에만 보조 안내로 보임', async () => {
        api.post.mockResolvedValue({ data: null })
        const { events } = render(pendingUser())

        expect(screen.getByRole('heading', { name: '메일함을 확인해 주세요' })).toBeInTheDocument()
        expect(screen.getByText('fan@mail.test').parentElement).toHaveTextContent('fan@mail.test 주소로 인증 메일을 보냈습니다.')
        expect(screen.getByText('메일이 보이지 않으면 스팸함도 확인해 주세요. 가장 최근에 받은 링크만 24시간 동안 사용할 수 있습니다.')).toBeInTheDocument()
        expect(screen.queryByText(/한 시간에 세 번까지/)).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '다른 계정으로 로그인' })).not.toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(api.post).toHaveBeenCalledWith('/api/users/me/email/verification')
        expect(await screen.findByText('인증 메일을 다시 보냈습니다.')).toBeInTheDocument()
        expect(screen.getByText('인증 메일은 주소마다 한 시간에 세 번까지 보낼 수 있습니다.')).toBeInTheDocument()
    })

    it('보낸 뒤 60초 동안 다시 보내기를 막고 남은 시간을 초 단위로 보여 줌', async () => {
        vi.useFakeTimers()
        api.post.mockResolvedValue({ data: null })
        render(pendingUser())
        const button = screen.getByRole('button', { name: '인증 메일 다시 보내기' })
        expect(waitStatus()).toHaveAttribute('role', 'status')
        expect(waitStatus()).toBeEmptyDOMElement()

        await press(button)

        expect(button).toBeDisabled()
        expect(button).toHaveAttribute('aria-describedby', 'pending-mail-wait')
        expect(shownWait()).toBe('60초 뒤에 다시 보낼 수 있습니다.')
        expect(spokenWait()).toBe('60초 뒤에 다시 보낼 수 있습니다.')

        await tick(1000)
        expect(shownWait()).toBe('59초 뒤에 다시 보낼 수 있습니다.')
        // 낭독기에는 매초 읽히지 않도록 시작 때 문구 유지
        expect(spokenWait()).toBe('60초 뒤에 다시 보낼 수 있습니다.')

        await tick(59000)
        expect(button).toBeEnabled()
        expect(waitStatus()).toBeEmptyDOMElement()

        await press(button)
        expect(api.post).toHaveBeenCalledTimes(2)
    })

    it('가입 직후 보낸 메일의 대기는 화면에 들어올 때부터 적용', () => {
        startMailWait()
        render(pendingUser())

        expect(screen.getByRole('button', { name: '인증 메일 다시 보내기' })).toBeDisabled()
        expect(shownWait()).toBe('60초 뒤에 다시 보낼 수 있습니다.')
    })

    it('한도를 넘은 429는 Retry-After만큼 막고 남은 시간을 알림', async () => {
        vi.useFakeTimers()
        api.post.mockRejectedValue({ response: { status: 429, data: { message: '요청이 너무 많습니다.' }, headers: { 'retry-after': '120' } } })
        render(pendingUser())
        const button = screen.getByRole('button', { name: '인증 메일 다시 보내기' })

        await press(button)

        expect(screen.getByRole('alert')).toHaveTextContent('요청이 많아 지금은 인증 메일을 보낼 수 없습니다.')
        expect(shownWait()).toBe('2분 뒤에 다시 보낼 수 있습니다.')
        expect(button).toBeDisabled()

        await tick(61000)
        expect(shownWait()).toBe('59초 뒤에 다시 보낼 수 있습니다.')

        await tick(59000)
        expect(button).toBeEnabled()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('Retry-After가 없는 429는 서버 문구를 그대로 보여 줌', async () => {
        api.post.mockRejectedValue({ response: { status: 429, data: { message: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' }, headers: {} } })
        const { events } = render(pendingUser())

        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('요청이 너무 많습니다. 잠시 후 다시 시도해주세요.')
        expect(screen.getByRole('button', { name: '인증 메일 다시 보내기' })).toBeEnabled()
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
        expect(await screen.findByText('new@mail.test 주소로 인증 메일을 보냈습니다.')).toBeInTheDocument()
        expect(screen.queryByLabelText('새 이메일')).not.toBeInTheDocument()
        // 새 주소로 보낸 메일도 같은 대기 적용
        expect(screen.getByRole('button', { name: '인증 메일 다시 보내기' })).toBeDisabled()
        expect(shownWait()).toBe('60초 뒤에 다시 보낼 수 있습니다.')
    })

    it('대기 중에는 주소 바꾸기 폼에서도 보내지 않고 남은 시간을 보여 줌', async () => {
        startMailWait()
        const { events } = render(pendingUser())

        await events.click(screen.getByRole('button', { name: '이메일 주소 바꾸기' }))
        await events.type(screen.getByLabelText('새 이메일'), 'new@mail.test')
        await events.type(screen.getByLabelText('현재 비밀번호'), 'secret-pass{Enter}')

        expect(screen.getByRole('button', { name: '이 주소로 보내기' })).toBeDisabled()
        expect(shownWait()).toMatch(/초 뒤에 다시 보낼 수 있습니다\.$/)
        expect(api.put).not.toHaveBeenCalled()
    })

    it('현재 비밀번호는 보기 단추로 확인할 수 있음', async () => {
        const { events } = render(pendingUser())

        await events.click(screen.getByRole('button', { name: '이메일 주소 바꾸기' }))
        const toggle = screen.getByRole('button', { name: '비밀번호 보기' })
        expect(screen.getByLabelText('현재 비밀번호')).toHaveAttribute('type', 'password')

        await events.click(toggle)

        expect(toggle).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByLabelText('현재 비밀번호')).toHaveAttribute('type', 'text')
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
})
