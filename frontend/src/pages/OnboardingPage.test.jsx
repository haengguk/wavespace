import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import OnboardingPage from './OnboardingPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ME = { id: 1, username: 'june', onboardingCompleted: false }
const networkError = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })

const renderOnboarding = (step = 1) => renderWithProviders(<OnboardingPage />, {
    route: `/welcome/${step}`,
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

describe('OnboardingPage 건너뛰기', () => {
    const GENRES = [{ code: 'KPOP', label: 'K-Pop' }, { code: 'ROCK', label: '록' }]
    const skipButton = () => screen.queryByRole('button', { name: '건너뛰기' })

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/users/me' ? ME : /genres/.test(url) ? GENRES : { content: [], last: true },
        }))
    })

    it('2~5단계는 저장 없이 다음 단계로 건너뛰고, 환영·마지막 단계에는 없음', async () => {
        const { events, getLocation } = renderOnboarding(1)
        expect(await screen.findByRole('heading', { level: 1, name: /환영합니다/ })).toBeInTheDocument()
        expect(skipButton()).toBeNull()

        await events.click(screen.getByRole('button', { name: '다음' }))
        for (const step of [2, 3, 4, 5]) {
            await waitFor(() => expect(getLocation().pathname).toBe(`/welcome/${step}`))
            await events.click(await screen.findByRole('button', { name: '건너뛰기' }))
        }

        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/6'))
        expect(skipButton()).toBeNull()
        expect(api.put).not.toHaveBeenCalled()
    })

    it('소개를 적으면 다음이 저장하므로 건너뛰기를 감추고, 지우면 다시 보임', async () => {
        const { events } = renderOnboarding(2)
        const bio = await screen.findByRole('textbox', { name: '한 줄 소개' })
        expect(skipButton()).not.toHaveClass('invisible')

        await events.type(bio, '재즈')
        expect(screen.getByText('건너뛰기')).toHaveClass('invisible')

        await events.clear(bio)
        expect(screen.getByText('건너뛰기')).not.toHaveClass('invisible')
    })

    it('장르를 고르면 감춤', async () => {
        const { events } = renderOnboarding(3)
        await events.click(await screen.findByRole('checkbox', { name: 'K-Pop' }))

        expect(screen.getByText('건너뛰기')).toHaveClass('invisible')
        expect(screen.getByText('1개 선택됨')).toBeInTheDocument()
    })
})

describe('OnboardingPage 두 탭', () => {
    let otherTab

    beforeEach(() => {
        otherTab = new BroadcastChannel('auth')
        api.get.mockReset()
        api.post.mockReset()
        api.post.mockResolvedValue({ data: null })
    })

    afterEach(() => otherTab.close())

    const answerMe = (me) => api.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/users/me' ? me : { content: [], last: true } }))

    it('다른 탭에서 온보딩을 끝내면 이 탭도 홈으로 감', async () => {
        answerMe(ME)
        const { getLocation, auth } = renderOnboarding(1)
        await screen.findByRole('heading', { level: 1, name: /환영합니다/ })

        // 제목이 그려진 직후에야 알림을 듣기 시작하므로, 먼저 지나간 알림을 놓치지 않게 다시 보내며 확인
        await waitFor(() => {
            otherTab.postMessage({ type: 'onboarding-completed' })
            expect(getLocation().pathname).toBe('/')
        })
        expect(auth.updateUser).toHaveBeenCalledWith({ onboardingCompleted: true })
        expect(api.post).not.toHaveBeenCalled()
    })

    it('이 탭에서 끝내면 다른 탭에 알림', async () => {
        answerMe(ME)
        const heard = vi.fn()
        otherTab.addEventListener('message', (event) => heard(event.data.type))
        const { events, getLocation } = renderOnboarding(1)

        await events.click(await screen.findByRole('button', { name: '나중에 하기' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/'))
        expect(api.post).toHaveBeenCalledWith('/api/users/me/onboarding/complete')
        await waitFor(() => expect(heard).toHaveBeenCalledWith('onboarding-completed'))
    })

    it('마친 뒤 다시 보러 온 탭은 다른 탭의 완료에 움직이지 않음', async () => {
        answerMe({ ...ME, onboardingCompleted: true })
        const { getLocation, auth } = renderOnboarding(1)
        await screen.findByRole('heading', { level: 1, name: /환영합니다/ })

        otherTab.postMessage({ type: 'onboarding-completed' })
        await new Promise((resolve) => { setTimeout(resolve, 50) })

        expect(getLocation().pathname).toBe('/welcome/1')
        expect(auth.updateUser).not.toHaveBeenCalled()
    })
})
