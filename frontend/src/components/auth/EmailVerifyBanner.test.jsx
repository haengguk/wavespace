import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import EmailVerifyBanner from './EmailVerifyBanner'

vi.mock('../../api/axios', () => ({ default: { post: vi.fn() } }))

const ME = { user: { id: 1, username: '파도' } }
const WAIT_KEY = 'wavespace_verify_mail_wait_until'

const renderBanner = () => renderWithProviders(<EmailVerifyBanner email="wave@mail.test" verified={false} />, ME)

describe('EmailVerifyBanner', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('이메일이 없으면 등록, 미인증이면 인증을 권하고 닫으면 다시 그려도 숨김', async () => {
        const { events, unmount } = renderWithProviders(<EmailVerifyBanner email={null} verified={false} />, ME)
        expect(screen.getByText('이메일을 등록하면 비밀번호를 잊어도 다시 설정할 수 있습니다.')).toBeInTheDocument()
        const register = screen.getByRole('link', { name: '이메일 등록' })
        expect(register).toHaveAttribute('href', '/profile/edit')
        // 배너의 유일한 할 일이라 글자만이 아니라 채움 있는 보조 단추
        expect(register).toHaveClass('bg-mb-surface-2', 'text-mb-text')

        await events.click(screen.getByRole('button', { name: /^안내 닫기/ }))
        expect(screen.queryByText(/비밀번호를 잊어도/)).toBeNull()
        unmount()

        const again = renderBanner()
        expect(screen.queryByText(/비밀번호를 잊어도/)).toBeNull()
        again.unmount()

        localStorage.clear()
        renderBanner()
        expect(screen.getByText('이메일을 인증하면 비밀번호를 잊어도 다시 설정할 수 있습니다.')).toBeInTheDocument()
    })

    it('프로필 화면에서는 설정으로 이동하지 않고 같은 모양의 단추로 받은 동작을 실행', async () => {
        const onRegister = vi.fn()
        const { events } = renderWithProviders(<EmailVerifyBanner email={null} verified={false} onRegister={onRegister} />, ME)

        const register = screen.getByRole('button', { name: '이메일 등록' })
        expect(register).toHaveClass('bg-mb-surface-2', 'text-mb-text')
        await events.click(register)
        expect(onRegister).toHaveBeenCalledTimes(1)
    })

    it('다시 보내면 대기 동안 단추를 잠그고 남은 시간을 띠 안에 알림', async () => {
        api.post.mockResolvedValue({})
        const { events } = renderBanner()

        await events.click(screen.getByRole('button', { name: '다시 보내기' }))

        expect(await screen.findByText('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')).toBeInTheDocument()
        const resend = screen.getByRole('button', { name: '다시 보내기' })
        expect(resend).toBeDisabled()
        expect(resend).toHaveAccessibleDescription('60초 뒤에 다시 보낼 수 있습니다.')
    })

    it('계정 설정에서 시작한 대기를 이어받아 같은 남은 시간을 보임', () => {
        sessionStorage.setItem(WAIT_KEY, String(Date.now() + 45000))
        renderBanner()

        const resend = screen.getByRole('button', { name: '다시 보내기' })
        expect(resend).toBeDisabled()
        expect(resend).toHaveAccessibleDescription('45초 뒤에 다시 보낼 수 있습니다.')
    })

    it('Retry-After가 있는 429는 오류 톤으로 알리고 그 시간만큼 기다림', async () => {
        api.post.mockRejectedValue({ response: { status: 429, headers: { 'retry-after': '300' }, data: {} } })
        const { events } = renderBanner()

        await events.click(screen.getByRole('button', { name: '다시 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('요청이 많아 지금은 인증 메일을 보낼 수 없습니다.')
        expect(screen.getByRole('button', { name: '다시 보내기' })).toHaveAccessibleDescription('5분 뒤에 다시 보낼 수 있습니다.')
    })

    it('그 밖의 실패는 오류 톤으로 알리고 바로 다시 누를 수 있음', async () => {
        api.post.mockRejectedValue({ response: { status: 500, data: {} } })
        const { events } = renderBanner()

        await events.click(screen.getByRole('button', { name: '다시 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(screen.getByRole('button', { name: '다시 보내기' })).toBeEnabled()
    })
})
