import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import OnboardingPage from './OnboardingPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ME = { id: 1, username: 'june', onboardingCompleted: false }
const networkError = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })

const renderOnboarding = () => renderWithProviders(<OnboardingPage />, {
    route: '/welcome/1',
    path: '/welcome/:step',
    user: { id: 1, username: 'june' },
})

describe('OnboardingPage 불러오기 오류', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('내 정보를 못 받으면 h1 오류 제목에 초점을 두고 alert로 알림', async () => {
        api.get.mockRejectedValue(networkError())
        renderOnboarding()

        const heading = await screen.findByRole('heading', { level: 1, name: '온보딩을 불러오지 못했습니다' })
        expect(heading.closest('[role="alert"]')).not.toBeNull()
        await waitFor(() => expect(heading).toHaveFocus())
    })

    it('다시 시도가 또 실패해도 새 오류 제목으로 초점이 돌아오고, 성공하면 단계 제목으로 이동', async () => {
        api.get.mockRejectedValueOnce(networkError()).mockRejectedValueOnce(networkError())
        const { events } = renderOnboarding()

        await events.click(await screen.findByRole('button', { name: '다시 시도' }))
        const again = await screen.findByRole('heading', { level: 1, name: '온보딩을 불러오지 못했습니다' })
        await waitFor(() => expect(again).toHaveFocus())

        api.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/users/me' ? ME : { content: [] } }))
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        const title = await screen.findByRole('heading', { level: 1, name: /환영합니다/ })
        await waitFor(() => expect(title).toHaveFocus())
        expect(api.get.mock.calls.filter(([url]) => url === '/api/users/me')).toHaveLength(3)
    })
})
