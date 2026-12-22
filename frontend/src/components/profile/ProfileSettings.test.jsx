import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { startReauth } from '../../utils/reauth'
import ProfileSettings from './ProfileSettings'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../hooks/useSocialProviders', () => ({ default: () => ['google', 'naver', 'kakao'] }))
vi.mock('../../utils/reauth', async (importOriginal) => ({ ...(await importOriginal()), startReauth: vi.fn() }))

const REAUTH_REQUIRED = { response: { status: 403, data: { code: 'REAUTH_REQUIRED', message: '본인 확인이 필요해요.' } } }
const confirmedIn = (section) => ({ reauthReturn: { result: 'ok', section } })
const user = { user: { id: 1, username: '파도' } }

const socialOnly = {
    bio: '',
    username: '파도',
    loginId: null,
    usernameChangeableAt: null,
    email: 'wave@mail.test',
    emailVerified: true,
    hasPassword: false,
    linkedProviders: ['google'],
    onSaved: vi.fn(),
    onUsernameChanged: vi.fn(),
    onEmailChanged: vi.fn(),
    onAccountChanged: vi.fn(),
}

describe('ProfileSettings', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.post.mockReset()
        startReauth.mockReset()
        api.get.mockResolvedValue({ data: [] })
    })

    it('소셜 전용 계정은 본인 확인 뒤 비밀번호를 처음 설정할 때 아이디도 함께 보냄', async () => {
        api.put.mockResolvedValue({ data: { bio: '' } })
        const { events, auth } = renderWithProviders(<ProfileSettings {...socialOnly} {...confirmedIn('password')} />, user)

        expect(screen.getByText(/본인 확인을 마쳤습니다/)).toBeInTheDocument()

        await events.type(screen.getByLabelText('새 비밀번호'), 'secret-pass')
        await events.type(screen.getByLabelText('새 비밀번호 확인'), 'secret-pass')
        // 아이디 칸이 비어 있으면 설정 단추가 꺼진 채
        const submit = screen.getByRole('button', { name: '비밀번호 설정' })
        expect(submit).toBeDisabled()

        // 형식에 맞지 않는 아이디로 내면 아이디 칸으로 돌려보냄
        const loginId = screen.getByLabelText('아이디', { selector: 'input' })
        await events.type(loginId, 'wa')
        await events.click(submit)
        expect(api.put).not.toHaveBeenCalled()
        expect(loginId).toHaveFocus()

        await events.clear(loginId)
        await events.type(loginId, 'Wave_Login')
        expect(loginId).toHaveValue('wave_login')
        await events.click(submit)

        expect(api.put).toHaveBeenCalledWith('/api/users/me', expect.objectContaining({
            password: 'secret-pass',
            loginId: 'wave_login',
        }))
        await vi.waitFor(() => expect(auth.logout).toHaveBeenCalledWith('passwordSet'))
    })

    it('운영자에게는 15자 비밀번호와 하루 로그인 유지를 안내하고 소셜 연결과 이메일 등록은 없음', async () => {
        const { events } = renderWithProviders(
            <ProfileSettings {...socialOnly} username="wavespace" loginId="op_login" hasPassword linkedProviders={[]} email={null} emailVerified={false} />,
            { user: { id: 1, username: 'wavespace', role: 'ADMIN' } },
        )

        expect(screen.getByText('15~72자로 입력해 주세요.')).toBeInTheDocument()
        expect(screen.getByText(/관리자는 하루 동안 접속하지 않으면 로그아웃됩니다/)).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '이메일 등록' })).toBeNull()
        expect(screen.queryByRole('heading', { name: '로그인 연결' })).toBeNull()

        await events.type(screen.getByLabelText('현재 비밀번호'), 'current-password')
        await events.type(screen.getByLabelText('새 비밀번호'), 'short-pass-14x')
        await events.type(screen.getByLabelText('새 비밀번호 확인'), 'short-pass-14x')
        await events.click(screen.getByRole('button', { name: '비밀번호 변경' }))
        expect(screen.getByText('비밀번호는 15~72자로 입력해 주세요.')).toBeInTheDocument()
        expect(api.put).not.toHaveBeenCalled()
    })

    it('아이디가 있는 계정은 비밀번호를 바꿀 때 아이디를 묻지 않음', () => {
        renderWithProviders(
            <ProfileSettings {...socialOnly} loginId="wave_login" hasPassword />,
            { user: { id: 1, username: '파도' } },
        )

        expect(screen.queryByLabelText('아이디', { selector: 'input' })).not.toBeInTheDocument()
    })

    it('본인 확인 전에는 비밀번호 칸이 잠기고 연결된 계정으로 확인을 시작함', async () => {
        const { events } = renderWithProviders(<ProfileSettings {...socialOnly} linkedProviders={['kakao', 'google']} />, user)

        expect(screen.getByLabelText('새 비밀번호')).toBeDisabled()
        expect(screen.getByLabelText('새 비밀번호 확인')).toBeDisabled()
        expect(screen.getByLabelText('아이디', { selector: 'input' })).toBeDisabled()
        // 소개는 독립된 폼이라 고치면 바로 저장 가능하고, 비밀번호 설정 버튼은 본인 확인 전 잠김
        await events.type(screen.getByLabelText('소개'), '새 소개')
        expect(screen.getByRole('button', { name: '소개 저장' })).toBeEnabled()
        expect(screen.getByRole('button', { name: '비밀번호 설정' })).toBeDisabled()

        const buttons = screen.getAllByRole('button', { name: /로 확인하기$/ })
        // 제공자 순서는 연결 순서와 상관없이 고정
        expect(buttons.map((button) => button.textContent)).toEqual(['구글로 확인하기', '카카오로 확인하기'])
        await events.click(buttons[1])

        expect(startReauth).toHaveBeenCalledWith('kakao', 'password')
    })

    it('다른 소셜 계정으로 확인하고 돌아오면 확인한 칸에 이유를 알리고 잠금을 유지함', () => {
        renderWithProviders(
            <ProfileSettings {...socialOnly} reauthReturn={{ result: 'mismatch', section: 'password' }} />,
            user,
        )

        expect(screen.getByRole('alert')).toHaveTextContent('다른 소셜 계정으로 로그인했습니다')
        expect(screen.getByLabelText('새 비밀번호')).toBeDisabled()
    })

    it('저장할 때 본인 확인이 만료됐다고 하면 확인 전 상태로 되돌림', async () => {
        api.put.mockRejectedValue(REAUTH_REQUIRED)
        const { events, auth } = renderWithProviders(
            <ProfileSettings {...socialOnly} loginId="wave_login" {...confirmedIn('password')} />,
            user,
        )

        await events.type(screen.getByLabelText('새 비밀번호'), 'secret-pass')
        await events.type(screen.getByLabelText('새 비밀번호 확인'), 'secret-pass')
        await events.click(screen.getByRole('button', { name: '비밀번호 설정' }))

        expect(await screen.findByText('본인 확인 시간이 지났습니다. 다시 확인해 주세요.')).toBeInTheDocument()
        expect(screen.getByLabelText('새 비밀번호')).toBeDisabled()
        expect(screen.getByRole('button', { name: '구글로 확인하기' })).toBeInTheDocument()
        expect(auth.logout).not.toHaveBeenCalled()
    })

    it('탈퇴에서 확인하고 돌아오면 탈퇴 칸이 열린 채 비밀번호 없이 탈퇴함', async () => {
        api.post.mockResolvedValue({ status: 204 })
        const { events, auth } = renderWithProviders(<ProfileSettings {...socialOnly} {...confirmedIn('withdraw')} />, user)

        const withdraw = screen.getByRole('button', { name: '회원 탈퇴' })
        expect(withdraw).toHaveAttribute('type', 'submit')
        expect(withdraw).toBeEnabled()
        await events.click(withdraw)

        expect(api.post).toHaveBeenCalledWith('/api/users/me/withdrawal', {})
        await vi.waitFor(() => expect(auth.logoutToHome).toHaveBeenCalled())
    })

    it('본인 확인 전에는 탈퇴 버튼이 잠김', async () => {
        const { events } = renderWithProviders(<ProfileSettings {...socialOnly} />, user)

        await events.click(screen.getByRole('button', { name: '회원 탈퇴' }))

        expect(screen.getByRole('button', { name: '회원 탈퇴' })).toBeDisabled()
        expect(screen.getAllByRole('button', { name: '구글로 확인하기' })).toHaveLength(2)
    })

    it('이메일에서 확인하고 돌아오면 입력 칸이 열려 있고 바꾸면 확인을 다 쓴 것으로 봄', async () => {
        api.put.mockResolvedValue({ status: 204 })
        const onEmailChanged = vi.fn()
        const { events } = renderWithProviders(
            <ProfileSettings {...socialOnly} onEmailChanged={onEmailChanged} {...confirmedIn('email')} />,
            user,
        )

        const input = screen.getByLabelText('새 이메일')
        expect(input).toBeEnabled()
        expect(screen.queryByLabelText('현재 비밀번호')).not.toBeInTheDocument()
        await events.type(input, 'new@mail.test')
        await events.click(screen.getByRole('button', { name: '인증 메일 보내기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/email', { email: 'new@mail.test', currentPassword: undefined })
        await vi.waitFor(() => expect(onEmailChanged).toHaveBeenCalled())
        // 한 번 쓴 확인은 다른 칸에서 다시 쓸 수 없음
        expect(screen.getByLabelText('새 비밀번호')).toBeDisabled()
    })

    it('비밀번호가 있는 계정은 본인 확인 블록 없이 현재 비밀번호를 물음', async () => {
        const { events } = renderWithProviders(<ProfileSettings {...socialOnly} hasPassword loginId="wave_login" />, user)

        expect(screen.queryByRole('button', { name: /로 확인하기$/ })).not.toBeInTheDocument()
        expect(screen.getByLabelText('현재 비밀번호')).toBeEnabled()
        await events.click(screen.getByRole('button', { name: '회원 탈퇴' }))
        const form = screen.getByLabelText('현재 비밀번호', { selector: '#withdraw-password' }).closest('form')
        expect(within(form).getByRole('button', { name: '회원 탈퇴' })).toBeEnabled()
    })

    it('비밀번호 칸은 모두 공용 입력칸이라 칸마다 이름이 다른 보기 단추를 가짐', async () => {
        const { events } = renderWithProviders(<ProfileSettings {...socialOnly} hasPassword loginId="wave_login" />, user)

        const current = screen.getByLabelText('현재 비밀번호')
        await events.type(current, 'old-pass')
        await events.click(screen.getByRole('button', { name: '현재 비밀번호 보기' }))
        expect(current).toHaveAttribute('type', 'text')
        expect(screen.getByRole('button', { name: '현재 비밀번호 보기' })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByLabelText('새 비밀번호')).toHaveAttribute('type', 'password')
        expect(screen.getByRole('button', { name: '새 비밀번호 보기' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '새 비밀번호 확인 보기' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '회원 탈퇴' }))
        expect(screen.getByLabelText('현재 비밀번호', { selector: '#withdraw-password' })).toHaveAttribute('type', 'password')
        expect(screen.getByRole('button', { name: '탈퇴용 비밀번호 보기' })).toBeInTheDocument()
    })

    it('소개 저장은 저장된 소개와 달라졌을 때만 켜짐', async () => {
        const { events } = renderWithProviders(<ProfileSettings {...socialOnly} bio="밤에는 시티팝" />, user)

        const save = screen.getByRole('button', { name: '소개 저장' })
        expect(save).toBeDisabled()
        await events.type(screen.getByLabelText('소개'), '!')
        expect(save).toBeEnabled()
        await events.type(screen.getByLabelText('소개'), '{Backspace}')
        expect(save).toBeDisabled()
    })

    it('비밀번호 변경은 현재·새·확인 세 칸이 모두 차야 켜짐', async () => {
        const { events } = renderWithProviders(
            <ProfileSettings {...socialOnly} loginId="wave_login" hasPassword />,
            user,
        )

        const submit = screen.getByRole('button', { name: '비밀번호 변경' })
        expect(submit).toBeDisabled()
        await events.type(screen.getByLabelText('현재 비밀번호'), 'old-pass-1')
        await events.type(screen.getByLabelText('새 비밀번호'), 'new-pass-1')
        expect(submit).toBeDisabled()
        await events.type(screen.getByLabelText('새 비밀번호 확인'), 'new-pass-2')
        expect(submit).toBeEnabled()

        // 서로 다르면 누른 뒤 문구로 알림
        await events.click(submit)
        expect(api.put).not.toHaveBeenCalled()
        expect(screen.getByText('새 비밀번호가 서로 일치하지 않습니다.')).toBeInTheDocument()
    })

    it('소개 폼은 비밀번호 폼과 독립적으로 저장됨', async () => {
        api.put.mockResolvedValue({ data: { bio: '새 소개' } })
        const onSaved = vi.fn()
        const { events } = renderWithProviders(<ProfileSettings {...socialOnly} onSaved={onSaved} />, user)

        await events.type(screen.getByLabelText('소개'), '새 소개')
        await events.click(screen.getByRole('button', { name: '소개 저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me', { bio: '새 소개' })
        await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith('새 소개'))
    })
})
