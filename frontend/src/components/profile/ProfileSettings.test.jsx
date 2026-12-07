import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import ProfileSettings from './ProfileSettings'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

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
        api.get.mockResolvedValue({ data: [] })
    })

    it('소셜 전용 계정은 비밀번호를 처음 설정할 때 아이디도 함께 보냄', async () => {
        api.put.mockResolvedValue({ data: { bio: '' } })
        const { events, auth } = renderWithProviders(<ProfileSettings {...socialOnly} />, { user: { id: 1, username: '파도' } })

        await events.type(screen.getByLabelText('새 비밀번호'), 'secret-pass')
        await events.type(screen.getByLabelText('새 비밀번호 확인'), 'secret-pass')
        await events.click(screen.getByRole('button', { name: '변경 저장' }))

        // 아이디 없이 내면 아이디 칸으로 돌려보냄
        expect(api.put).not.toHaveBeenCalled()
        const loginId = screen.getByLabelText('아이디', { selector: 'input' })
        expect(loginId).toHaveFocus()

        await events.type(loginId, 'Wave_Login')
        expect(loginId).toHaveValue('wave_login')
        await events.click(screen.getByRole('button', { name: '변경 저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me', expect.objectContaining({
            password: 'secret-pass',
            loginId: 'wave_login',
        }))
        await vi.waitFor(() => expect(auth.logout).toHaveBeenCalledWith('passwordSet'))
    })

    it('아이디가 있는 계정은 비밀번호를 바꿀 때 아이디를 묻지 않음', () => {
        renderWithProviders(
            <ProfileSettings {...socialOnly} loginId="wave_login" hasPassword />,
            { user: { id: 1, username: '파도' } },
        )

        expect(screen.queryByLabelText('아이디', { selector: 'input' })).not.toBeInTheDocument()
    })
})
