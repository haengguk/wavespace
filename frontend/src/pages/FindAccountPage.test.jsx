import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import FindAccountPage from './FindAccountPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const httpError = (status, { headers = {}, data = {} } = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, headers, data } })
const renderPage = () => renderWithProviders(<FindAccountPage />, { route: '/find-account' })
const emailField = () => screen.getByLabelText('이메일')
const sendButton = () => screen.getByRole('button', { name: '메일 보내기' })

describe('FindAccountPage', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('이메일로 요청하면 계정이 있는지 드러내지 않는 안내로 바뀌고, 다른 이메일로 다시 요청할 수 있음', async () => {
        api.post.mockResolvedValue({})
        const { events } = renderPage()

        await events.type(emailField(), 'june@example.com')
        await events.click(sendButton())

        expect(await screen.findByRole('heading', { level: 1, name: '메일을 확인해 주세요' })).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/auth/password-reset/request', { email: 'june@example.com' })
        expect(screen.getByText(/^인증된 이메일이라면/)).toHaveAttribute('role', 'status')
        expect(screen.queryByLabelText('이메일')).toBeNull()

        await events.click(screen.getByRole('button', { name: '다른 이메일로 다시 요청' }))
        expect(emailField()).toBeInTheDocument()
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('비었거나 형식이 틀린 이메일은 보내지 않고 입력칸에 초점과 이유를 남김', async () => {
        const { events } = renderPage()

        await events.click(sendButton())
        expect(emailField()).toHaveFocus()
        expect(emailField()).toBeInvalid()
        expect(emailField()).toHaveAccessibleDescription('이메일을 입력해 주세요.')

        await events.type(emailField(), 'june@example')
        await events.click(sendButton())
        expect(emailField()).toHaveAccessibleDescription('올바른 이메일 주소를 입력해 주세요.')
        expect(api.post).not.toHaveBeenCalled()
    })

    it('보내는 동안에는 단추를 잠가 같은 요청을 두 번 보내지 않음', async () => {
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events } = renderPage()

        await events.type(emailField(), 'june@example.com')
        await events.dblClick(sendButton())
        expect(api.post).toHaveBeenCalledTimes(1)

        await act(async () => finish({}))
        expect(await screen.findByRole('heading', { level: 1, name: '메일을 확인해 주세요' })).toBeInTheDocument()
    })

    it('보내지 못하면 입력한 이메일을 둔 채 알리고, 다시 보내 성공하면 안내로 넘어감', async () => {
        api.post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce({})
        const { events } = renderPage()

        await events.type(emailField(), 'june@example.com')
        await events.click(sendButton())

        expect(await screen.findByRole('alert')).toHaveTextContent('요청을 보내지 못했습니다.')
        expect(emailField()).toHaveValue('june@example.com')
        await waitFor(() => expect(sendButton()).toBeEnabled())

        await events.click(sendButton())
        expect(await screen.findByRole('heading', { level: 1, name: '메일을 확인해 주세요' })).toBeInTheDocument()
    })

    it.each([
        ['남은 시간을 주면 그 시간을 분으로 올려 알림', { 'retry-after': '121' }, '3분 뒤에 다시 시도해 주세요.'],
        ['남은 시간이 없으면 시간 없이 알림', {}, '잠시 후 다시 시도해 주세요.'],
    ])('횟수 제한에 걸리면 %s', async (_name, headers, expected) => {
        api.post.mockRejectedValue(httpError(429, { headers }))
        const { events } = renderPage()

        await events.type(emailField(), 'june@example.com')
        await events.click(sendButton())

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('요청 시도가 너무 많습니다.')
        expect(alert).toHaveTextContent(expected)
        expect(emailField()).toHaveValue('june@example.com')
    })
})
