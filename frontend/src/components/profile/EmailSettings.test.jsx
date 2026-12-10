import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import EmailSettings from './EmailSettings'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const ME = { user: { id: 1, username: '파도', hasPassword: true } }
const WAIT_KEY = 'wavespace_verify_mail_wait_until'
const rateLimited = (seconds) => ({ response: { status: 429, headers: { 'retry-after': String(seconds) }, data: {} } })

const renderSettings = (props) => renderWithProviders(
    <EmailSettings email="wave@mail.test" verified={false} onChanged={vi.fn()} {...props} />,
    ME,
)

describe('EmailSettings', () => {
    beforeEach(() => {
        api.post.mockReset()
        api.put.mockReset()
    })

    it('인증 메일을 다시 보내면 대기 동안 단추를 잠그고 남은 시간을 알리며 대기를 탭에 남김', async () => {
        api.post.mockResolvedValue({})
        const { events } = renderSettings()

        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(api.post).toHaveBeenCalledWith('/api/users/me/email/verification')
        expect(await screen.findByText('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')).toBeInTheDocument()
        const resend = screen.getByRole('button', { name: '인증 메일 다시 보내기' })
        expect(resend).toBeDisabled()
        expect(resend).toHaveAccessibleDescription('60초 뒤에 다시 보낼 수 있습니다.')
        expect(Number(sessionStorage.getItem(WAIT_KEY))).toBeGreaterThan(Date.now())
    })

    it('Retry-After가 있는 429는 오류 톤 알림과 함께 그 시간만큼 기다림', async () => {
        api.post.mockRejectedValue(rateLimited(120))
        const { events } = renderSettings()

        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('요청이 많아 지금은 인증 메일을 보낼 수 없습니다.')
        expect(screen.getByRole('button', { name: '인증 메일 다시 보내기' })).toHaveAccessibleDescription('2분 뒤에 다시 보낼 수 있습니다.')
    })

    it('그 밖의 실패도 오류 톤으로 알리고 대기는 걸지 않음', async () => {
        api.post.mockRejectedValue({ response: { status: 500, data: { message: '메일 서버에 연결하지 못했습니다.' } } })
        const { events } = renderSettings()

        await events.click(screen.getByRole('button', { name: '인증 메일 다시 보내기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('메일 서버에 연결하지 못했습니다.')
        expect(screen.getByRole('button', { name: '인증 메일 다시 보내기' })).toBeEnabled()
    })

    it('인증 안내 띠에서 시작한 대기를 이어받아 같은 남은 시간을 보임', () => {
        sessionStorage.setItem(WAIT_KEY, String(Date.now() + 30000))
        renderSettings()

        const resend = screen.getByRole('button', { name: '인증 메일 다시 보내기' })
        expect(resend).toBeDisabled()
        expect(resend).toHaveAccessibleDescription('30초 뒤에 다시 보낼 수 있습니다.')
    })

    it('인증된 주소를 바꾸면 새 주소를 "주소로" 문장으로 알리고, 비밀번호 칸은 보기 단추를 갖춤', async () => {
        api.put.mockResolvedValue({ status: 204 })
        const { events } = renderSettings({ verified: true })

        await events.click(screen.getByRole('button', { name: '이메일 변경' }))
        await events.type(screen.getByLabelText('새 이메일'), 'new@mail.test')
        const password = screen.getByLabelText('현재 비밀번호')
        await events.type(password, 'secret-pass')
        await events.click(screen.getByRole('button', { name: '이메일 변경용 비밀번호 보기' }))
        expect(password).toHaveAttribute('type', 'text')

        await events.click(screen.getByRole('button', { name: '인증 메일 보내기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/email', { email: 'new@mail.test', currentPassword: 'secret-pass' })
        expect(await screen.findByText((_, element) => element?.tagName === 'P'
            && element.textContent.startsWith('new@mail.test 주소로 인증 메일을 보냈습니다.'))).toBeInTheDocument()

        // 바로 다시 보내지 않도록 새 주소 입력도 대기 동안 잠김
        await events.click(screen.getByRole('button', { name: '이메일 변경' }))
        expect(screen.getByRole('button', { name: '인증 메일 보내기' })).toBeDisabled()
    })
})
