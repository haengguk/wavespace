import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import SignupPage from './SignupPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const TAKEN = '이미 사용 중인 사용자 이름입니다.'
const AGREEMENTS_ERROR = '필수 약관에 모두 동의해 주세요.'

// 사용 가능 확인은 taken에 든 이름만 쓸 수 없다고 답함. 소셜 제공자 목록은 비워 둠
function mockGets(taken = []) {
    api.get.mockImplementation((url, config) => {
        if (url === '/api/users/username-availability') {
            const name = config.params.username
            return Promise.resolve({
                data: taken.includes(name)
                    ? { available: false, reason: 'TAKEN', message: TAKEN }
                    : { available: true, reason: null, message: null },
            })
        }
        return Promise.resolve({ data: [] })
    })
}

async function fill(events, { loginId = 'wave_fan', username = '파도타기', password = 'secret-pass', email = 'fan@mail.test' } = {}) {
    await events.type(screen.getByLabelText('아이디'), loginId)
    await events.type(screen.getByLabelText('비밀번호'), password)
    await events.type(screen.getByLabelText('사용자 이름'), username)
    await events.type(screen.getByLabelText('이메일'), email)
    await events.click(screen.getByLabelText('모두 동의'))
}

describe('SignupPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        mockGets()
    })

    it('로그인 전환 링크와 약관 보기 링크는 눌림 영역 44px', () => {
        renderWithProviders(<SignupPage />, { route: '/signup' })

        const login = screen.getByRole('link', { name: '로그인' })
        expect(login).toHaveClass('inline-flex', 'min-h-11', 'items-center')
        expect(login.parentElement).toHaveTextContent('이미 계정이 있으신가요? 로그인')
        const views = screen.getAllByRole('link', { name: /^보기/ })
        expect(views.length).toBeGreaterThan(0)
        views.forEach((link) => expect(link).toHaveClass('h-11', 'min-w-11', 'justify-center'))
    })

    it('아이디와 사용자 이름을 따로 보내고 같은 아이디로 로그인해 이메일 인증 대기 화면으로 감', async () => {
        const auth = {
            accessToken: 'token',
            expiresIn: 900,
            user: { id: 1, username: '파도타기', onboardingCompleted: false, emailVerificationPending: true },
        }
        api.post.mockImplementation((url) => Promise.resolve(url === '/api/auth/login' ? { data: auth } : { data: {} }))
        const { events, auth: context, getLocation } = renderWithProviders(<SignupPage />, { route: '/signup' })

        // 대문자는 소문자로 받아 줌
        await fill(events, { loginId: 'Wave_Fan' })
        expect(screen.getByLabelText('아이디')).toHaveValue('wave_fan')
        expect(await screen.findByText('사용할 수 있는 이름입니다.')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '회원가입' }))

        await vi.waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/auth/signup', expect.objectContaining({
            loginId: 'wave_fan',
            username: '파도타기',
            password: 'secret-pass',
            email: 'fan@mail.test',
        })))
        expect(api.post).toHaveBeenCalledWith('/api/auth/login', { loginId: 'wave_fan', password: 'secret-pass' })
        expect(context.login).toHaveBeenCalledWith(auth)
        await vi.waitFor(() => expect(getLocation().pathname).toBe('/verify-email/pending'))
        // 가입과 함께 보낸 인증 메일을 곧바로 다시 보내지 않도록 대기 화면의 재전송 대기 시작
        expect(Number(sessionStorage.getItem('wavespace_verify_mail_wait_until'))).toBeGreaterThan(Date.now())
    })

    it('비밀번호 보기 단추로 입력한 값을 확인해도 칸을 벗어난 것으로 보지 않음', async () => {
        const { events } = renderWithProviders(<SignupPage />, { route: '/signup' })
        const password = screen.getByLabelText('비밀번호')

        await events.type(password, 'abc')
        await events.click(screen.getByRole('button', { name: '비밀번호 보기' }))

        expect(password).toHaveAttribute('type', 'text')
        expect(password).toHaveFocus()
        expect(password).toHaveAttribute('aria-invalid', 'false')
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('쓸 수 없는 사용자 이름은 입력칸 아래에 알리고 제출하지 않음', async () => {
        mockGets(['파도타기'])
        const { events } = renderWithProviders(<SignupPage />, { route: '/signup' })

        await fill(events)
        const field = screen.getByLabelText('사용자 이름')
        await vi.waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'))
        expect(screen.getByText(TAKEN)).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '회원가입' }))

        expect(api.post).not.toHaveBeenCalled()
        expect(field).toHaveFocus()
    })

    it('아이디 형식이 맞지 않으면 아이디 칸으로 돌려보냄', async () => {
        const { events } = renderWithProviders(<SignupPage />, { route: '/signup' })

        await fill(events, { loginId: '파도' })
        await events.click(screen.getByRole('button', { name: '회원가입' }))

        expect(api.post).not.toHaveBeenCalled()
        expect(screen.getByLabelText('아이디')).toHaveFocus()
        expect(screen.getByRole('alert')).toHaveTextContent('아이디는 4~30자')
    })

    it('필수 약관 오류는 체크하는 동안이 아니라 약관 묶음을 떠난 뒤에 보이고, 모두 동의하면 사라짐', async () => {
        const { events } = renderWithProviders(<SignupPage />, { route: '/signup' })
        const terms = screen.getByLabelText(/이용약관에 동의/)

        await events.click(terms)
        expect(screen.queryByText(AGREEMENTS_ERROR)).not.toBeInTheDocument()

        await events.click(screen.getByRole('heading', { name: '회원가입' }))
        expect(await screen.findByText(AGREEMENTS_ERROR)).toBeInTheDocument()
        expect(screen.getByRole('group', { name: '약관 동의' })).toHaveAccessibleDescription(AGREEMENTS_ERROR)

        await events.click(screen.getByLabelText(/개인정보 수집/))
        expect(screen.getByText(AGREEMENTS_ERROR)).toBeInTheDocument()
        await events.click(screen.getByLabelText(/만 14세/))
        expect(screen.queryByText(AGREEMENTS_ERROR)).not.toBeInTheDocument()

        // 다 채운 뒤 다시 꺼도 떠나기 전에는 알리지 않음
        await events.click(terms)
        expect(screen.queryByText(AGREEMENTS_ERROR)).not.toBeInTheDocument()
    })

    it('이미 쓰는 아이디라는 409는 아이디 칸에 붙이고 고치면 지움', async () => {
        api.post.mockRejectedValue({ response: { status: 409, data: { message: '이미 사용 중인 아이디입니다.' }, headers: {} } })
        const { events } = renderWithProviders(<SignupPage />, { route: '/signup' })

        await fill(events)
        await events.click(screen.getByRole('button', { name: '회원가입' }))

        const loginId = screen.getByLabelText('아이디')
        await vi.waitFor(() => expect(loginId).toHaveFocus())
        expect(loginId).toHaveAttribute('aria-invalid', 'true')
        expect(screen.getByText('이미 사용 중인 아이디입니다.')).toBeInTheDocument()

        await events.type(loginId, '2')
        expect(loginId).toHaveAttribute('aria-invalid', 'false')
        expect(screen.queryByText('이미 사용 중인 아이디입니다.')).not.toBeInTheDocument()
    })
})
