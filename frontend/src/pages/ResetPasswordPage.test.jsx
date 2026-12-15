import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ResetPasswordPage from './ResetPasswordPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

describe('ResetPasswordPage', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('새 비밀번호와 확인 칸을 각각의 보기 단추로 따로 보여 줌', async () => {
        const { events } = renderWithProviders(<ResetPasswordPage />, { route: '/reset-password?token=abc123' })
        const password = screen.getByLabelText('새 비밀번호')
        const confirm = screen.getByLabelText('새 비밀번호 확인')

        await events.click(screen.getByRole('button', { name: '새 비밀번호 확인 보기' }))

        expect(confirm).toHaveAttribute('type', 'text')
        expect(password).toHaveAttribute('type', 'password')
        expect(screen.getByRole('button', { name: '새 비밀번호 보기' })).toHaveAttribute('aria-pressed', 'false')
        expect(password).toHaveAttribute('autocomplete', 'new-password')
        expect(password).toHaveAccessibleDescription(/변경하면 모든 기기에서 로그아웃됩니다/)
    })
})
