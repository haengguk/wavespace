import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { resetGenreCache } from '../components/onboarding/genreMood'
import { liftTone } from '../components/onboarding/stageTone'
import { renderWithProviders } from '../test/render'
import { coverTone, FALLBACK_DARK, FALLBACK_LIGHT } from '../utils/coverTone'
import OnboardingPage from './OnboardingPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

// 커버 주소의 이름이 곧 색. 모르는 주소는 무채색
const TONES = { pop: coverTone([30, 90, 200]), rock: coverTone([190, 40, 50]), song: coverTone([40, 150, 80]), person: coverTone([150, 60, 170]), black: FALLBACK_DARK }
const toneOf = (url) => TONES[url?.split('/')[3]] ?? FALLBACK_LIGHT
vi.mock('../hooks/useCoverTone', () => ({ loadCoverTone: (url) => Promise.resolve(toneOf(url)) }))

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
        await events.click(within(stars).getByRole('radio', { name: '4점' }))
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

describe('OnboardingPage 스테이지', () => {
    const cover = (name) => `https://img.test/${name}/100x100bb.jpg`
    const song = (id, title, name) => ({ ...SONG, itunesTrackId: id, title, imageUrl: cover(name) })
    const stageColor = () => document.querySelector('.mb-stage').style.getPropertyValue('--mb-cover')
    const expectColor = (tone) => waitFor(() => expect(stageColor()).toBe(liftTone(tone).cover))
    const person = { ...PERSON, recentSongs: [{ songId: 1, title: '곡', imageUrl: cover('person') }] }
    // 팝은 검정 커버 다음에 파랑, 힙합은 모두 무채색
    const genreCovers = { POP: ['black', 'white', 'pop'], ROCK: ['rock'], HIPHOP: ['black', 'white'] }
    const genres = [{ code: 'POP', label: '팝' }, { code: 'ROCK', label: '록' }, { code: 'HIPHOP', label: '힙합/랩' }]

    const open = (path, { me = ME, reviews = [], people = [person] } = {}) => {
        api.get.mockImplementation((url) => {
            const params = new URLSearchParams(url.split('?')[1])
            if (url === '/api/users/me') return Promise.resolve({ data: me })
            if (url === '/api/users/me/reviews') return Promise.resolve({ data: reviews })
            if (url.startsWith('/api/users/me/follow-suggestions')) return Promise.resolve({ data: people })
            if (url.startsWith('/api/genres')) return Promise.resolve({ data: genres })
            if (url.startsWith('/api/music/previews')) return Promise.resolve({ data: [] })
            if (params.get('size') === '10') return Promise.resolve({ data: { content: genreCovers[params.get('genres')].map((name, index) => song(index, '곡', name)) } })
            return Promise.resolve({ data: { content: [song(11, '밤편지', 'song'), song(12, '무채색 곡', 'black')], last: true } })
        })
        return renderWithProviders(<OnboardingPage />, { route: path, path: '/welcome/:step', user: { id: 1, username: 'june' } })
    }

    beforeEach(() => {
        resetGenreCache()
        Object.values(api).forEach((mock) => mock.mockReset())
        api.put.mockImplementation((url, body) => Promise.resolve({ data: body ?? null }))
        api.post.mockImplementation((url, body) => Promise.resolve({ data: { id: 5, rating: body?.rating } }))
        api.delete.mockResolvedValue({ data: null })
    })

    it('장르를 고르면 무채색 커버를 건너뛴 첫 색으로 바뀌고, 모두 무채색인 장르는 이전 색 유지, 모두 해제하면 첫 화면의 인기 곡 색', async () => {
        const { events } = open('/welcome/1')
        await screen.findByRole('checkbox', { name: '팝' })
        await expectColor(TONES.song)

        await events.click(screen.getByRole('checkbox', { name: '팝' }))
        await expectColor(TONES.pop)
        await events.click(screen.getByRole('checkbox', { name: '록' }))
        await expectColor(TONES.rock)
        await events.click(screen.getByRole('checkbox', { name: '힙합/랩' }))
        expect(screen.getByText('3개 선택됨')).toBeInTheDocument()
        await expectColor(TONES.rock)

        await events.click(screen.getByRole('button', { name: '모두 해제' }))
        await expectColor(TONES.song)
        expect(screen.getByRole('button', { name: '건너뛰기' })).toBeInTheDocument()
    })

    it('고른 장르·평가·팔로우가 색과 미리보기에 차례로 반영되고 단계를 넘겨도 이어짐', async () => {
        const { events, getLocation } = open('/welcome/1')
        await events.click(await screen.findByRole('checkbox', { name: '팝' }))
        await expectColor(TONES.pop)
        await events.click(screen.getByRole('button', { name: '다음' }))

        await screen.findByRole('heading', { level: 1, name: '첫 곡을 평가해 보세요' })
        expect(stageColor()).toBe(liftTone(TONES.pop).cover)
        expect(screen.getByText('0 / 3곡 평가됨')).toBeInTheDocument()

        await events.click(within(await screen.findByRole('radiogroup', { name: '밤편지 별점' })).getByRole('radio', { name: '4점' }))
        await expectColor(TONES.song)
        expect(within(screen.getByRole('list', { name: '최근 평가한 곡' })).getByText('밤편지')).toBeInTheDocument()
        // 무채색 커버 곡을 평가해도 이전 색 유지
        await events.click(within(screen.getByRole('radiogroup', { name: '무채색 곡 별점' })).getByRole('radio', { name: '5점' }))
        expect(await screen.findByText('2 / 3곡 평가됨')).toBeInTheDocument()
        expect(stageColor()).toBe(liftTone(TONES.song).cover)
        await events.click(screen.getByRole('button', { name: '다음' }))

        await events.click(await screen.findByRole('button', { name: '팔로우, 새벽산책' }))
        await expectColor(TONES.person)
        expect(within(screen.getByRole('list', { name: '팔로우한 사람' })).getByText('새벽산책')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '다음' }))

        await screen.findByRole('heading', { level: 1, name: 'june님의 음악 공간이 준비됐습니다' })
        await expectColor(TONES.song)
        expect(screen.getAllByRole('definition').map((value) => value.textContent)).toEqual(['1개', '2곡', '4.5', '1명'])

        // 되돌아가도 팔로우한 사람과 평가가 그대로 남음
        await events.click(screen.getByRole('button', { name: '이전' }))
        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/3'))
        expect(await screen.findByRole('button', { name: '팔로잉, 새벽산책' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '팔로잉, 새벽산책' }))
        await expectColor(TONES.song)
        expect(screen.getByRole('button', { name: '건너뛰기' })).toBeInTheDocument()
    })

    it('다시 들어온 사람은 남긴 평가로 세 칸과 색을 채움', async () => {
        const reviews = [1, 2, 3, 4].map((id) => ({ id, rating: 4, songItunesTrackId: id, songTitle: `평가한 곡 ${id}`, songImageUrl: cover(id === 4 ? 'song' : 'white'), createdAt: `2026-12-0${id}T00:00:00` }))
        open('/welcome/2', { me: { ...ME, onboardingCompleted: true }, reviews })

        expect(await screen.findByText('취향 분석 준비 완료')).toBeInTheDocument()
        expect(within(screen.getByRole('list', { name: '최근 평가한 곡' })).getAllByText(/평가한 곡/).map((title) => title.textContent)).toEqual(['평가한 곡 2', '평가한 곡 3', '평가한 곡 4'])
        await expectColor(TONES.song)
    })

    it('추천할 사람이 없으면 제목도 나중에 해도 된다고 바뀌고, 평가로 돌아갈 수 있음', async () => {
        const { events, getLocation } = open('/welcome/3', { people: [] })

        expect(await screen.findByRole('heading', { level: 1, name: '팔로우는 나중에 해도 됩니다' })).toBeInTheDocument()
        expect(screen.queryByText(/홈의 ‘팔로잉’ 탭/)).toBeNull()
        expect(screen.getByRole('button', { name: '건너뛰기' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '곡 평가하기' }))
        await waitFor(() => expect(getLocation().pathname).toBe('/welcome/2'))
    })

    it('기록 없이 마무리에 오면 인기 곡 색과 인기 곡 기준 안내로 시작함', async () => {
        open('/welcome/4')

        expect(await screen.findByText('인기 곡 기준으로 시작합니다.')).toBeInTheDocument()
        expect(screen.queryByRole('term')).toBeNull()
        await expectColor(TONES.song)
    })

    it('장르만 바꿀 때 바꾼 것이 있으면 취소가 먼저 확인하고, 저장하지 않고 나갈 수 있음', async () => {
        const { events, getLocation } = open('/welcome/genres')
        await events.click(await screen.findByRole('checkbox', { name: '팝' }))
        await events.click(screen.getByRole('button', { name: '취소' }))

        await events.click(await screen.findByRole('button', { name: '저장하지 않고 나가기' }))
        await waitFor(() => expect(getLocation().pathname).toBe('/profile'))
        expect(api.put).not.toHaveBeenCalled()
    })
})
