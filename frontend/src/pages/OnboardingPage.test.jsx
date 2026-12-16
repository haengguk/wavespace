import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { resetGenreCache } from '../components/onboarding/genreMood'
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

const GENRES = [{ code: 'KPOP', label: 'K-Pop' }, { code: 'ROCK', label: '록' }]
const SONG = { itunesTrackId: 11, title: '밤편지', artist: '아이유', album: '앨범', imageUrl: null, releaseYear: 2017, genre: 'K-Pop' }
const PERSON = { id: 9, username: '새벽산책', avatarPath: null, bio: '', overlappingGenres: ['K-Pop'], recentSongs: [], matchPercent: null }

const answerAll = (me = ME) => api.get.mockImplementation((url) => Promise.resolve({
    data: url === '/api/users/me' ? me
        : url === '/api/users/me/reviews' ? []
            : url.startsWith('/api/users/me/follow-suggestions') ? [PERSON]
                : url.startsWith('/api/genres') ? GENRES
                    : { content: [SONG], last: true },
}))

describe('OnboardingPage 건너뛰기와 다음', () => {
    const skipButton = () => screen.queryByRole('button', { name: '건너뛰기' })
    const nextButton = () => screen.queryByRole('button', { name: '다음' })

    beforeEach(() => {
        resetGenreCache()
        api.get.mockReset()
        api.put.mockReset()
        api.post.mockReset()
        api.delete.mockReset()
        answerAll()
    })

    it('아무것도 고르지 않으면 저장 없이 네 단계를 건너뛰고, 마지막 단계에는 건너뛰기와 나중에 하기가 없음', async () => {
        const { events, getLocation } = renderOnboarding(1)
        expect(await screen.findByRole('heading', { level: 1, name: 'june님, 환영합니다. 좋아하는 장르부터 골라 주세요' })).toBeInTheDocument()

        for (const step of [1, 2, 3]) {
            await waitFor(() => expect(getLocation().pathname).toBe(`/welcome/${step}`))
            expect(nextButton()).toBeNull()
            expect(screen.getByRole('button', { name: '나중에 하기' })).toBeInTheDocument()
            await events.click(await screen.findByRole('button', { name: '건너뛰기' }))
        }

        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/4'))
        expect(skipButton()).toBeNull()
        expect(screen.queryByRole('button', { name: '나중에 하기' })).toBeNull()
        expect(screen.getByRole('button', { name: '시작하기' })).toBeInTheDocument()
        expect(api.put).not.toHaveBeenCalled()
    })

    it('장르를 하나라도 고르면 다음, 모두 풀면 다시 건너뛰기', async () => {
        api.put.mockResolvedValue({ data: { genres: ['KPOP'] } })
        const { events, getLocation } = renderOnboarding(1)
        const kpop = await screen.findByRole('checkbox', { name: 'K-Pop' })

        await events.click(kpop)
        expect(skipButton()).toBeNull()
        await events.click(kpop)
        expect(nextButton()).toBeNull()
        expect(skipButton()).toBeInTheDocument()

        await events.click(kpop)
        await events.click(nextButton())
        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/2'))
        expect(api.put).toHaveBeenCalledWith('/api/users/me/genres', { genres: ['KPOP'] })
    })

    it('저장해 둔 장르를 모두 풀고 건너뛰면 빈 선택으로 저장', async () => {
        answerAll({ ...ME, preferredGenres: ['ROCK'] })
        api.put.mockResolvedValue({ data: { genres: [] } })
        const { events, getLocation } = renderOnboarding(1)

        await events.click(await screen.findByRole('checkbox', { name: '록' }))
        await events.click(screen.getByRole('button', { name: '건너뛰기' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/2'))
        expect(api.put).toHaveBeenCalledWith('/api/users/me/genres', { genres: [] })
    })

    it('곡을 평가하거나 사람을 팔로우하면 다음으로 바뀌고, 되돌리면 건너뛰기', async () => {
        api.post.mockResolvedValue({ data: { id: 5, rating: 4 } })
        api.put.mockResolvedValue({ data: null })
        api.delete.mockResolvedValue({ data: null })
        const { events, getLocation } = renderOnboarding(2)

        const stars = await screen.findByRole('radiogroup', { name: '밤편지 별점' })
        expect(skipButton()).toBeInTheDocument()
        await events.click(within(stars).getAllByRole('radio')[3])
        await waitFor(() => expect(nextButton()).toBeInTheDocument())
        await events.click(nextButton())

        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/3'))
        expect(skipButton()).toBeInTheDocument()
        await events.click(await screen.findByRole('button', { name: /^팔로우/ }))
        expect(nextButton()).toBeInTheDocument()
        await events.click(await screen.findByRole('button', { name: /^팔로잉/ }))
        expect(skipButton()).toBeInTheDocument()
    })
})

describe('OnboardingPage 나가기', () => {
    const at = (path, me, state) => {
        answerAll(me)
        return renderWithProviders(<OnboardingPage />, {
            route: state ? { pathname: path, state } : path,
            path: '/welcome/:step',
            user: { id: 1, username: 'june' },
        })
    }

    beforeEach(() => {
        resetGenreCache()
        api.get.mockReset()
        api.put.mockReset()
        api.post.mockReset()
        api.post.mockResolvedValue({ data: null })
    })

    it('나중에 하기는 완료로 남기지 않고 홈으로 나감', async () => {
        const { events, getLocation, auth } = at('/welcome/1')
        await events.click(await screen.findByRole('button', { name: '나중에 하기' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/'))
        expect(api.post).not.toHaveBeenCalled()
        expect(auth.updateUser).not.toHaveBeenCalled()
    })

    it('로그인 전에 보던 화면이 있으면 단계를 오가도 잊지 않고 그곳으로 나감', async () => {
        const { events, getLocation } = at('/welcome/1', ME, { returnTo: '/songs/7' })
        await events.click(await screen.findByRole('button', { name: '건너뛰기' }))
        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/2'))
        await events.click(screen.getByRole('button', { name: '나중에 하기' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/songs/7'))
    })

    it('마무리 화면의 디깅 시작은 온보딩을 완료하고 디깅으로 감', async () => {
        const { events, getLocation, auth } = at('/welcome/4')
        await events.click(await screen.findByRole('link', { name: '디깅 시작' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/dig'))
        expect(api.post).toHaveBeenCalledWith('/api/users/me/onboarding/complete')
        expect(auth.updateUser).toHaveBeenCalledWith({ onboardingCompleted: true })
    })

    it('온보딩을 미룬 사람도 선호 장르 바꾸기는 장르 한 화면만 열고 저장하면 돌아감', async () => {
        api.put.mockResolvedValue({ data: { genres: ['KPOP'] } })
        const { events, getLocation } = at('/welcome/genres', ME, { returnTo: '/dig' })

        expect(await screen.findByRole('heading', { level: 1, name: '좋아하는 장르를 골라 주세요' })).toBeInTheDocument()
        expect(screen.queryByRole('list', { name: '온보딩 진행' })).toBeNull()
        await events.click(await screen.findByRole('checkbox', { name: 'K-Pop' }))
        await events.click(screen.getByRole('button', { name: '저장' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/dig'))
        expect(api.post).not.toHaveBeenCalled()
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
        const { events, getLocation } = renderOnboarding(4)

        await events.click(await screen.findByRole('button', { name: '시작하기' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/'))
        expect(api.post).toHaveBeenCalledWith('/api/users/me/onboarding/complete')
        await waitFor(() => expect(heard).toHaveBeenCalledWith('onboarding-completed'))
    })

    it('마친 뒤 다시 보러 온 탭은 다른 탭의 완료에 움직이지 않음', async () => {
        answerMe({ ...ME, onboardingCompleted: true })
        const { getLocation, auth } = renderOnboarding(1)
        await screen.findByRole('heading', { level: 1, name: '좋아하는 장르를 골라 주세요' })

        otherTab.postMessage({ type: 'onboarding-completed' })
        await new Promise((resolve) => { setTimeout(resolve, 50) })

        expect(getLocation().pathname).toBe('/welcome/1')
        expect(auth.updateUser).not.toHaveBeenCalled()
    })
})
