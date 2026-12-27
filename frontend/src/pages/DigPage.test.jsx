import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { readPreparedDig, savePreparedDig } from '../components/dig/digResume'
import { clearFeedback } from '../components/dig/feedbackQueue'
import { useCoverHeadState } from '../components/layout/coverHeadStore'
import { IDLE_PROGRESS, PlayerContext } from '../context/playerState'
import { renderWithProviders } from '../test/render'
import { SESSION_CLEARED_EVENT } from '../utils/authChannel'
import { FALLBACK_LIGHT } from '../utils/coverTone'
import DigPage from './DigPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

// 평가 창은 지연 로딩이라 첫 변환이 findBy 대기 시간을 넘기지 않도록 미리 불러 둠
beforeAll(() => import('../components/ui/ReviewDialog'))

const USER = { id: 7, username: 'listener', role: 'USER' }

const card = (id, title, extra = {}) => ({
    song: {
        itunesTrackId: id,
        title,
        artist: `가수 ${id}`,
        itunesArtistId: id + 1000,
        album: null,
        imageUrl: `https://example.test/${id}/100x100bb.jpg`,
        genre: 'Alternative',
        releaseYear: 2020,
        durationMs: 200000,
        averageRating: 0,
        reviewCount: 0,
    },
    previewUrl: `https://example.test/${id}.m4a`,
    source: 'CHART',
    reason: { seedArtist: null, seedKind: null, rating: null, users: [], totalUserCount: 0, list: null, genreLabel: null },
    ...extra,
})

const SIMILAR = card(101, '첫 번째 곡', {
    source: 'SIMILAR_ARTIST',
    reason: {
        seedArtist: { name: '검정치마', itunesArtistId: 555 },
        seedKind: 'RATING',
        rating: 4.5,
        users: [],
        totalUserCount: 0,
        list: null,
        genreLabel: null,
    },
})
const CHART = card(102, '두 번째 곡')
const READY = { status: 'READY', seedArtist: null, genre: null, familiarity: null, cards: [SIMILAR, CHART] }
const GENRES = [
    { code: 'ROCK', label: '록' },
    { code: 'JAZZ', label: '재즈' },
    { code: 'CLASSICAL', label: '클래식' },
]

function fakePlayer() {
    return {
        current: null,
        playing: false,
        error: '',
        play: vi.fn(),
        toggle: vi.fn(),
        seek: vi.fn(),
        close: vi.fn(),
        stopHidden: vi.fn(),
        isCurrent: () => false,
        subscribeProgress: () => () => {},
        getProgress: () => IDLE_PROGRESS,
    }
}

// 목록 스냅숏은 기록 키별로 남으므로 담은 곡 탭은 테스트마다 다른 키로 시작
const renderDig = ({ route = '/dig', user = USER, player = fakePlayer() } = {}) => {
    const result = renderWithProviders(
        <PlayerContext.Provider value={player}>
            <Routes>
                <Route path="/dig" element={<DigPage />} />
                <Route path="/dig/weekly" element={<DigPage />} />
                <Route path="/dig/saved" element={<DigPage />} />
            </Routes>
        </PlayerContext.Provider>,
        { route, user },
    )
    return { ...result, player }
}

const mockSession = (...responses) => {
    const queue = [...responses]
    api.get.mockImplementation((url) => {
        if (url === '/api/dig/session') {
            const next = queue.length > 1 ? queue.shift() : queue[0]
            return next instanceof Error ? Promise.reject(next) : Promise.resolve({ data: next })
        }
        return Promise.resolve({ data: {} })
    })
}

const sessionCalls = () => api.get.mock.calls.filter(([url]) => url === '/api/dig/session')

// 장르 목록과, 고른 장르·친숙도를 그대로 돌려주는 직접 고르기 세션
const mockPickedSession = () => {
    api.get.mockImplementation((url, config) => {
        if (url === '/api/genres/preferred') return Promise.resolve({ data: GENRES })
        if (url !== '/api/dig/session') return Promise.resolve({ data: {} })
        const params = config?.params ?? {}
        return Promise.resolve({
            data: { status: 'READY', seedArtist: null, genre: params.genre ?? null, familiarity: params.familiarity ?? null, cards: [CHART] },
        })
    })
}

const item = (entry, state) => ({ song: entry.song, state })
const FRIEND = card(103, '세 번째 곡', {
    source: 'FRIEND_RATING',
    reason: { seedArtist: null, seedKind: null, rating: null, users: [], totalUserCount: 0, list: null, genreLabel: null },
})
const WEEKLY_READY = {
    status: 'READY', reason: null, weekStart: '2026-12-07', total: 3, saved: 0, rated: 0, skipped: 0,
    cards: [SIMILAR, CHART, FRIEND],
    items: [item(SIMILAR, 'PENDING'), item(CHART, 'PENDING'), item(FRIEND, 'PENDING')],
    previous: null,
}

const mockWeekly = ({ current, created }) => {
    api.get.mockImplementation((url) => {
        if (url !== '/api/dig/weekly/current') return Promise.resolve({ data: {} })
        return current instanceof Error ? Promise.reject(current) : Promise.resolve({ data: current })
    })
    api.post.mockImplementation((url) => {
        if (url !== '/api/dig/weekly') return Promise.resolve({ data: {} })
        return created instanceof Error ? Promise.reject(created) : Promise.resolve({ data: created })
    })
}

const playedIds = (player) => player.play.mock.calls.map(([queue, , options]) => [queue[0].id, options?.hideBar])

describe('DigPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset().mockResolvedValue({ data: {} })
        api.delete.mockReset().mockResolvedValue({})
    })

    afterEach(() => {
        vi.useRealTimers()
        clearFeedback()
    })

    it('로그인하지 않으면 인기 곡 커버 부채꼴과 로그인 버튼을 보여 주고 디깅 세션은 조회하지 않음', async () => {
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/songs/popular?size=10' ? { content: [card(901, '예시 곡').song, card(902, '둘째 예시').song] } : {},
        }))
        const { container } = renderDig({ user: null })

        expect(await screen.findByRole('heading', { name: '모르는 곡을 30초씩 들어 보세요' })).toBeInTheDocument()
        await waitFor(() => expect(container.querySelectorAll('.mb-dig-fan img')).toHaveLength(2))
        expect(container.querySelector('.mb-dig-fan')).toHaveAttribute('aria-hidden', 'true')
        expect(screen.getByRole('link', { name: '로그인하고 시작하기' })).toHaveAttribute('href', '/login')
        expect(screen.queryByRole('article')).toBeNull()
        expect(screen.queryByRole('tab', { name: '담은 곡' })).toBeNull()
        expect(api.get.mock.calls.some(([url]) => url.startsWith('/api/dig'))).toBe(false)
    })

    it('로그인하지 않았는데 인기 곡을 못 받으면 부채꼴 없이 문장과 로그인 버튼만', async () => {
        api.get.mockRejectedValue(new Error('network'))
        const { container } = renderDig({ user: null })

        expect(await screen.findByRole('link', { name: '로그인하고 시작하기' })).toHaveAttribute('href', '/login')
        await waitFor(() => expect(container.querySelector('.mb-dig-fan')).toBeNull())
        expect(screen.getByRole('heading', { name: '모르는 곡을 30초씩 들어 보세요' })).toBeInTheDocument()
    })

    it('시작 전에는 고른 곡 커버를 첫 곡이 맨 앞인 부채꼴로 펼치고 조건 도구를 바로 두며, 시작하면 첫 곡 카드부터 넘김', async () => {
        mockSession(READY)
        const { events, container } = renderDig()

        expect(await screen.findByRole('tab', { name: '오늘' })).toHaveAttribute('aria-selected', 'true')
        const start = await screen.findByRole('button', { name: '디깅 시작' })
        // 맨 앞 커버는 카드와 같은 크기 주소라 시작하면 카드 커버가 바로 뜸
        expect([...container.querySelectorAll('.mb-dig-fan img')].map((img) => img.getAttribute('src')))
            .toEqual(['https://example.test/101/600x600bb.webp', 'https://example.test/102/300x300bb.webp'])
        expect(screen.getByRole('radiogroup', { name: '디깅 방식' })).toBeInTheDocument()
        expect(screen.queryByRole('article')).toBeNull()

        await events.click(start)

        expect(within(screen.getByRole('article', { name: /첫 번째 곡/ })).getByRole('slider', { name: '재생 위치' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '담기' })).toBeInTheDocument()
        expect(container.querySelector('.mb-dig-fan')).toBeNull()
        expect(screen.queryByRole('radiogroup', { name: '디깅 방식' })).toBeNull()
    })

    it('조건을 바꿔 새 묶음을 받는 동안에는 이전 부채꼴과 문장을 흐리게 두고 시작 단추 대신 상태 문구를 보여 줌', async () => {
        let resolvePicked
        api.get.mockImplementation((url, config) => {
            if (url === '/api/genres/preferred') return Promise.resolve({ data: GENRES })
            if (config?.params?.familiarity) return new Promise((resolve) => { resolvePicked = resolve })
            return Promise.resolve({ data: READY })
        })
        const { events } = renderDig()

        expect(await screen.findByRole('heading', { name: '오늘 디깅 2곡을 준비했습니다.' })).toBeInTheDocument()
        await events.click(screen.getByRole('radio', { name: '직접 고르기' }))

        expect(screen.getByRole('region', { name: '오늘 디깅 2곡을 준비했습니다.' })).toHaveAttribute('aria-busy', 'true')
        expect(screen.queryByRole('button', { name: '디깅 시작' })).toBeNull()
        expect(screen.getByText('곡을 불러오고 있습니다.')).toHaveAttribute('role', 'status')

        await act(async () => {
            resolvePicked({ data: { status: 'READY', seedArtist: null, genre: null, familiarity: 'NEW', cards: [CHART] } })
        })

        expect(screen.getByRole('region', { name: '모든 장르에서 새로운 1곡을 준비했습니다.' })).not.toHaveAttribute('aria-busy')
        expect(screen.getByRole('button', { name: '디깅 시작' })).toBeEnabled()
    })

    it('요약에서 조건 바꾸기를 누르면 미리 받아 둔 다음 판으로 조건 선택 화면에 돌아감', async () => {
        mockSession(READY, { ...READY, cards: [FRIEND] })
        const { events } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
        await events.click(screen.getByRole('button', { name: '넘기기' }))
        await events.click(await screen.findByRole('button', { name: '넘기기' }))

        const summary = await screen.findByRole('region', { name: '2곡을 모두 넘겼습니다.' })
        expect(within(summary).getByText('다시 시작하면 지금 넘긴 곡을 빼고 새로 추천합니다.')).toBeInTheDocument()
        await waitFor(() => expect(sessionCalls()).toHaveLength(2))
        await events.click(within(summary).getByRole('button', { name: '조건 바꾸기' }))

        expect(await screen.findByRole('heading', { name: '오늘 디깅 1곡을 준비했습니다.' })).toBeInTheDocument()
        expect(screen.getByRole('radiogroup', { name: '디깅 방식' })).toBeInTheDocument()
        expect(sessionCalls()).toHaveLength(2)
    })

    it('마지막 곡의 저장이 끝나기 전에는 다음 판을 미리 받지 않음', async () => {
        mockSession(READY)
        const { events } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
        await events.click(screen.getByRole('button', { name: '넘기기' }))
        let finishSaving
        api.put.mockImplementation(() => new Promise((resolve) => { finishSaving = resolve }))
        await events.click(await screen.findByRole('button', { name: '넘기기' }))

        expect(await screen.findByRole('region', { name: '2곡을 모두 넘겼습니다.' })).toBeInTheDocument()
        expect(sessionCalls()).toHaveLength(1)

        await act(async () => finishSaving({ data: null }))
        await waitFor(() => expect(sessionCalls()).toHaveLength(2))
    })

    it('시작하면 하단 바 없이 첫 곡을 재생하고, 버튼으로 담기·넘기기를 저장한 뒤 요약을 보여 줌', async () => {
        mockSession(READY)
        const { events, player } = renderDig()

        expect(await screen.findByRole('heading', { name: '오늘 디깅 2곡을 준비했습니다.' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '디깅 시작' }))

        expect(playedIds(player)).toEqual([['101', true]])
        expect(screen.getByText('1 / 2')).toBeInTheDocument()
        expect(screen.getByText('4.5점을 준 검정치마와 비슷한 아티스트')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '담기' }))

        expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/101', {
            action: 'SAVE', source: 'SIMILAR_ARTIST', seedArtistId: 555, seedKind: 'RATING', viaUserId: null, viaListId: null,
        })
        expect(playedIds(player)).toEqual([['101', true], ['102', true]])
        expect(await screen.findByText('2 / 2')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '넘기기' }))

        expect(api.put).toHaveBeenLastCalledWith('/api/dig/feedback/102', expect.objectContaining({ action: 'SKIP', source: 'CHART' }))
        expect(player.stopHidden).toHaveBeenCalled()
        const summary = await screen.findByRole('region', { name: '2곡 중 1곡을 담았습니다.' })
        expect(within(summary).getByRole('link', { name: '첫 번째 곡' })).toBeInTheDocument()
        expect(within(summary).queryByRole('link', { name: '두 번째 곡' })).toBeNull()
        expect(within(summary).getByRole('link', { name: '담은 곡 보기' })).toHaveAttribute('href', '/dig/saved')
        expect(within(summary).getByText('담은 곡을 앞으로의 디깅에 반영합니다.')).toBeInTheDocument()
    })

    it('모두 넘겼으면 담은 곡을 반영한다는 안내 대신 넘긴 곡을 뺀다고 알림', async () => {
        mockSession({ ...READY, cards: [CHART] })
        const { events } = renderDig()

        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
        await events.click(screen.getByRole('button', { name: '넘기기' }))

        const summary = await screen.findByRole('region', { name: '1곡을 모두 넘겼습니다.' })
        expect(within(summary).getByText('다시 시작하면 지금 넘긴 곡을 빼고 새로 추천합니다.')).toBeInTheDocument()
        expect(within(summary).queryByText('담은 곡을 앞으로의 디깅에 반영합니다.')).toBeNull()
    })

    it('아티스트 화면에서 시작한 디깅은 고른 아티스트가 기준이라 반영한다는 안내가 없음', async () => {
        mockSession({ ...READY, seedArtist: { name: '검정치마', itunesArtistId: 555 }, cards: [SIMILAR] })
        const { events } = renderDig({ route: '/dig?seed=555' })

        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
        await events.click(screen.getByRole('button', { name: '담기' }))

        const summary = await screen.findByRole('region', { name: '1곡 중 1곡을 담았습니다.' })
        expect(within(summary).queryByText('담은 곡을 앞으로의 디깅에 반영합니다.')).toBeNull()
    })

    it('앞 카드의 Apple Music 배지는 그 곡의 스토어 화면을 새 창으로 열고, 주소가 없는 곡에는 배지가 없음', async () => {
        const storeUrl = 'https://music.apple.com/kr/album/1?i=101'
        mockSession({ ...READY, cards: [{ ...SIMILAR, song: { ...SIMILAR.song, storeUrl } }, { ...CHART, song: { ...CHART.song, storeUrl: null } }] })
        const { events } = renderDig()

        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
        const badge = screen.getByRole('link', { name: 'Apple Music에서 듣기' })
        expect(badge).toHaveAttribute('href', storeUrl)
        expect(badge).toHaveAttribute('target', '_blank')

        await events.click(screen.getByRole('button', { name: '넘기기' }))
        expect(await screen.findByRole('article', { name: '두 번째 곡, 가수 102' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'Apple Music에서 듣기' })).toBeNull()
    })

    it('시작 전 부채꼴 맨 앞 첫 곡부터 넘기는 동안까지 화면 바탕과 상단 막대를 카드 커버 색으로 칠하고, 카드가 없으면 흰 바탕', async () => {
        mockSession(READY)
        const bar = renderHook(() => useCoverHeadState())
        const { events, container } = renderDig()
        const backdrop = () => container.querySelector('.mb-dig-backdrop')

        // 예시 주소는 색을 읽을 수 없는 호스트라 연회색
        const startButton = await screen.findByRole('button', { name: '디깅 시작' })
        // 하단 막대 톤은 바탕의 맨 아래 끝이 정함. 내용 바로 뒤에 두면 바탕이 화면 높이까지 늘어난 만큼 어긋남
        expect(backdrop()).toHaveClass('relative', 'min-h-dvh')
        expect(backdrop().lastElementChild).toHaveClass('absolute', 'bottom-0')
        // 막대 값은 바탕을 그린 뒤 효과에서 바뀌므로 바탕이 아니라 막대를 기다림
        await waitFor(() => expect(bar.result.current).toMatchObject({ tone: FALLBACK_LIGHT, overHead: true, slow: false }))
        expect(backdrop()).toHaveAttribute('data-tone', 'light')
        expect(backdrop().style.getPropertyValue('--mb-cover')).toBe('#f3f4f6')
        // 조건을 고르는 동안은 빠르게, 카드를 넘기는 동안과 요약으로 넘어갈 때는 천천히 전환
        expect(backdrop()).toHaveAttribute('data-quick')

        await events.click(startButton)
        await waitFor(() => expect(bar.result.current).toMatchObject({ tone: FALLBACK_LIGHT, slow: true }))
        expect(backdrop()).toHaveAttribute('data-tone', 'light')
        expect(backdrop()).not.toHaveAttribute('data-quick')

        await events.click(screen.getByRole('button', { name: '담기' }))
        await events.click(await screen.findByRole('button', { name: '넘기기' }))
        await screen.findByRole('region', { name: '2곡 중 1곡을 담았습니다.' })
        await waitFor(() => expect(bar.result.current).toMatchObject({ tone: null, overHead: false }))
        expect(backdrop()).not.toHaveAttribute('data-tone')
        expect(backdrop()).not.toHaveAttribute('data-quick')
    })

    it('취향 이웃 카드는 취향 일치와 함께 이름을 프로필 링크로 보여 주고, 담으면 그 이웃을 출처로 보냄', async () => {
        const neighbor = card(201, '이웃의 곡', {
            source: 'TASTE_NEIGHBOR',
            reason: {
                seedArtist: null, seedKind: null, rating: null, list: null, genreLabel: null,
                users: [{ id: 77, username: 'mellow_jin', rating: 5, matchPercent: 80 }], totalUserCount: 1,
            },
        })
        mockSession({ status: 'READY', seedArtist: null, genre: null, familiarity: null, cards: [neighbor, CHART] })
        const { events } = renderDig()

        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        const name = screen.getByRole('link', { name: 'mellow_jin' })
        expect(name).toHaveAttribute('href', '/users/77')
        expect(name.closest('p')).toHaveTextContent('취향이 80% 맞는 mellow_jin님이 5점을 남긴 곡')

        await events.click(screen.getByRole('button', { name: '담기' }))

        expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/201', {
            action: 'SAVE', source: 'TASTE_NEIGHBOR', seedArtistId: null, seedKind: null, viaUserId: 77, viaListId: null,
        })
    })

    it('카드를 오른쪽으로 밀면 담고 왼쪽으로 밀면 넘기며, 놓는 순간 다음 곡을 재생함', async () => {
        mockSession(READY)
        const { events, player, container } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        const drag = (toX) => {
            const front = container.querySelector('[data-front]')
            front.getBoundingClientRect = () => ({ width: 360, height: 520, top: 0, left: 0, right: 360, bottom: 520, x: 0, y: 0 })
            fireEvent.pointerDown(front, { pointerId: 1, clientX: 180, clientY: 200, button: 0, pointerType: 'touch' })
            fireEvent.pointerMove(front, { pointerId: 1, clientX: 180 + Math.sign(toX - 180) * 12, clientY: 201 })
            fireEvent.pointerMove(front, { pointerId: 1, clientX: toX, clientY: 204 })
            fireEvent.pointerUp(front, { pointerId: 1, clientX: toX, clientY: 204 })
        }

        act(() => drag(330))
        expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/101', expect.objectContaining({ action: 'SAVE', source: 'SIMILAR_ARTIST' }))
        expect(playedIds(player)).toEqual([['101', true], ['102', true]])
        expect(await screen.findByText('2 / 2')).toBeInTheDocument()

        await waitFor(() => expect(container.querySelector('[data-front]')).not.toBeNull())
        act(() => drag(20))
        await waitFor(() => expect(api.put).toHaveBeenLastCalledWith('/api/dig/feedback/102', expect.objectContaining({ action: 'SKIP' })))
        expect(await screen.findByRole('region', { name: '2곡 중 1곡을 담았습니다.' })).toBeInTheDocument()
    })

    it('방향키로 담고 넘기며, 재생 막대에 포커스가 있으면 방향키는 판단하지 않고 Z로 직전 판단을 되돌림', async () => {
        mockSession(READY)
        const player = { ...fakePlayer(), isCurrent: (id) => id === '101' }
        const { events } = renderDig({ player })
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        screen.getByRole('slider', { name: '재생 위치' }).focus()
        await events.keyboard('{ArrowRight}')
        expect(api.put).not.toHaveBeenCalled()
        expect(screen.getByText('1 / 2')).toBeInTheDocument()

        screen.getByRole('button', { name: '넘기기' }).focus()
        await events.keyboard('{ArrowRight}')
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/101', expect.objectContaining({ action: 'SAVE' })))
        expect(await screen.findByText('2 / 2')).toBeInTheDocument()

        await events.keyboard('z')
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/dig/feedback/101'))
        expect(screen.getByText('1 / 2')).toBeInTheDocument()
        expect(playedIds(player).at(-1)).toEqual(['101', true])
        expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()

        await events.keyboard('{ArrowLeft}')
        await waitFor(() => expect(api.put).toHaveBeenLastCalledWith('/api/dig/feedback/101', expect.objectContaining({ action: 'SKIP' })))
    })

    it('조건 바꾸기 줄에 초점이 있으면 방향키로 판단하지 않고, 판단 단추에 초점이 있으면 ↑로 평가 창을 엶', async () => {
        mockSession(READY)
        const { events } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        screen.getByRole('button', { name: '조건 바꾸기' }).focus()
        await events.keyboard('{ArrowRight}')
        await events.keyboard('{ArrowUp}')
        expect(api.put).not.toHaveBeenCalled()
        expect(screen.queryByRole('heading', { name: '평가 남기기' })).not.toBeInTheDocument()

        screen.getByRole('button', { name: '담기' }).focus()
        await events.keyboard('{ArrowUp}')
        expect(await screen.findByRole('heading', { name: '평가 남기기' })).toBeInTheDocument()
    })

    it('담기 저장에 두 번 실패하면 카드로 돌아가지 않고 담은 곡에서 빼며 곡 이름으로 안내함', async () => {
        mockSession(READY)
        api.put.mockRejectedValue(new Error('network'))
        const { events, player } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        await events.click(screen.getByRole('button', { name: '담기' }))
        expect(screen.getByText('담은 곡', { selector: 'p' })).toHaveTextContent('담은 곡 1')

        expect(await screen.findByText('첫 번째 곡을 담지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.')).toBeInTheDocument()
        expect(api.put).toHaveBeenCalledTimes(2)
        expect(screen.getByText('2 / 2')).toBeInTheDocument()
        expect(playedIds(player).at(-1)).toEqual(['102', true])
        expect(screen.queryByText('담은 곡', { selector: 'p' })).toBeNull()
    })

    it('남은 저장이 있으면 담은 곡 목록과 이번 주 묶음은 저장이 끝난 뒤에 조회함', async () => {
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/dig/session' ? READY
                : url === '/api/dig/saved' ? { content: [{ song: SIMILAR.song, inListenLater: false, savedAt: null }], last: true }
                : url === '/api/dig/weekly/current' ? WEEKLY_READY : {},
        }))
        const { events } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
        let finishSaving
        api.put.mockImplementation(() => new Promise((resolve) => { finishSaving = resolve }))
        await events.click(screen.getByRole('button', { name: '담기' }))
        const called = (path) => api.get.mock.calls.some(([url]) => url === path)

        await events.click(screen.getByRole('tab', { name: '이번 주' }))
        expect(called('/api/dig/weekly/current')).toBe(false)
        await events.click(screen.getByRole('tab', { name: '담은 곡' }))
        expect(called('/api/dig/saved')).toBe(false)

        await act(async () => finishSaving({ data: null }))
        expect(await screen.findByRole('link', { name: '첫 번째 곡' })).toBeInTheDocument()
        expect(called('/api/dig/weekly/current')).toBe(false)

        await events.click(screen.getByRole('tab', { name: '이번 주' }))
        expect(await screen.findByRole('heading', { name: '이번 주 디깅 3곡을 준비했습니다.' })).toBeInTheDocument()
    })

    it('평가는 리뷰를 등록한 뒤 평가로 기록하고, 창이 닫히면 다음 곡으로 넘어감', async () => {
        mockSession(READY)
        api.post.mockResolvedValue({ data: {} })
        const { events, player } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        await events.click(screen.getByRole('button', { name: '평가' }))
        const dialog = await screen.findByRole('dialog')
        await events.click(within(dialog).getByRole('radio', { name: '4.5점' }))
        await events.click(within(dialog).getByRole('button', { name: '평가 등록' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({
            itunesTrackId: 101, title: '첫 번째 곡', rating: 4.5,
        })))
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/101', expect.objectContaining({ action: 'RATE' })))
        expect(await screen.findByText('2 / 2')).toBeInTheDocument()
        expect(playedIds(player).at(-1)).toEqual(['102', true])
        expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    })

    it('추천할 곡이 없으면 빈 상태 안내를 보여 줌', async () => {
        mockSession({ status: 'EMPTY', seedArtist: null, genre: null, familiarity: null, cards: [] })
        renderDig()

        expect(await screen.findByRole('heading', { name: '지금은 새로 추천할 곡이 없습니다' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '선호 장르 설정' })).toHaveAttribute('href', '/welcome/genres')
        // 직접 고르기로 옮겨 갈 수 있도록 조건 도구는 그대로 둠
        expect(await screen.findByRole('radiogroup', { name: '디깅 방식' })).toBeInTheDocument()
    })

    it('직접 고르기는 장르와 친숙도를 주소에 담아 세션을 다시 받고, 진행 중에는 선택 도구 대신 모드 라벨을 보여 줌', async () => {
        const top = card(301, 'So What', {
            source: 'GENRE_TOP',
            reason: { seedArtist: null, seedKind: null, rating: null, users: [], totalUserCount: 0, list: null, genreLabel: '재즈' },
        })
        api.get.mockImplementation((url, config) => {
            if (url === '/api/genres/preferred') return Promise.resolve({ data: GENRES })
            const picked = Boolean(config?.params?.familiarity)
            return Promise.resolve({ data: picked
                ? { status: 'READY', seedArtist: null, genre: config.params.genre ?? null, familiarity: config.params.familiarity, cards: [top] }
                : READY })
        })
        const { events } = renderDig()

        expect(await screen.findByRole('heading', { name: '오늘 디깅 2곡을 준비했습니다.' })).toBeInTheDocument()
        expect(screen.queryByRole('radiogroup', { name: '장르' })).toBeNull()

        await events.click(screen.getByRole('radio', { name: '직접 고르기' }))

        expect(await screen.findByRole('heading', { name: '모든 장르에서 새로운 1곡을 준비했습니다.' })).toBeInTheDocument()
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: { familiarity: 'NEW' } })
        expect(screen.getByRole('radio', { name: '새로운 곡' })).toHaveAttribute('aria-checked', 'true')
        expect(screen.getByText('평가하거나 담은 적 없는 아티스트의 곡만 고릅니다.')).toBeInTheDocument()

        const genreChip = screen.getByRole('radio', { name: '재즈' })
        await events.click(genreChip)

        expect(await screen.findByRole('heading', { name: '재즈 장르에서 새로운 1곡을 준비했습니다.' })).toBeInTheDocument()
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: { genre: 'JAZZ', familiarity: 'NEW' } })
        expect(screen.getByRole('radio', { name: '재즈' })).toHaveFocus()

        await events.click(screen.getByRole('radio', { name: '친숙한 곡' }))

        expect(await screen.findByRole('heading', { name: '재즈 장르에서 친숙한 1곡을 준비했습니다.' })).toBeInTheDocument()
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: { genre: 'JAZZ', familiarity: 'FAMILIAR' } })

        await events.click(screen.getByRole('button', { name: '디깅 시작' }))

        expect(screen.queryByRole('radiogroup', { name: '디깅 방식' })).toBeNull()
        expect(screen.getByText('재즈 · 친숙한 곡')).toBeInTheDocument()
        expect(screen.getByText('재즈 인기곡')).toBeInTheDocument()
    })

    it('장르 칩을 방향키로 훑는 동안은 선택 표시만 옮기고, 멈추면 마지막 장르로 세션을 한 번만 다시 받음', async () => {
        mockPickedSession()
        const { getLocation } = renderDig({ route: '/dig?familiarity=NEW' })
        const all = await screen.findByRole('radio', { name: '전체' })
        await waitFor(() => expect(sessionCalls()).toHaveLength(1))

        vi.useFakeTimers()
        act(() => all.focus())
        for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) {
            fireEvent.keyDown(document.activeElement, { key })
        }

        const jazz = screen.getByRole('radio', { name: '재즈' })
        expect(jazz).toHaveAttribute('aria-checked', 'true')
        expect(jazz).toHaveFocus()
        expect(screen.getByRole('radio', { name: '전체' })).toHaveAttribute('aria-checked', 'false')
        expect(sessionCalls()).toHaveLength(1)
        expect(getLocation().search).toBe('?familiarity=NEW')

        await act(async () => { vi.advanceTimersByTime(399) })
        expect(sessionCalls()).toHaveLength(1)

        await act(async () => { vi.advanceTimersByTime(1) })
        expect(getLocation().search).toBe('?genre=JAZZ&familiarity=NEW')
        expect(sessionCalls()).toHaveLength(2)
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: { genre: 'JAZZ', familiarity: 'NEW' } })
        expect(screen.getByRole('radio', { name: '재즈' })).toHaveFocus()
        expect(screen.getByRole('radio', { name: '재즈' })).toHaveAttribute('aria-checked', 'true')
    })

    it('방향키로 옮긴 장르는 칩 묶음을 벗어나면 기다리지 않고 바로 반영', async () => {
        mockPickedSession()
        const { getLocation } = renderDig({ route: '/dig?familiarity=NEW' })
        const all = await screen.findByRole('radio', { name: '전체' })
        await waitFor(() => expect(sessionCalls()).toHaveLength(1))

        vi.useFakeTimers()
        act(() => all.focus())
        fireEvent.keyDown(all, { key: 'ArrowRight' })
        expect(sessionCalls()).toHaveLength(1)

        await act(async () => { screen.getByRole('radio', { name: '친숙한 곡' }).focus() })

        expect(getLocation().search).toBe('?genre=ROCK&familiarity=NEW')
        expect(sessionCalls()).toHaveLength(2)
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: { genre: 'ROCK', familiarity: 'NEW' } })
    })

    it('직접 고르기에서 고를 곡이 없으면 다른 조건을 고르라고 안내하고, 내 취향으로 돌아갔다 와도 고른 값을 이어 씀', async () => {
        api.get.mockImplementation((url, config) => {
            if (url === '/api/genres/preferred') return Promise.resolve({ data: GENRES })
            return Promise.resolve({ data: config?.params?.familiarity
                ? { status: 'EMPTY', seedArtist: null, genre: config.params.genre ?? null, familiarity: config.params.familiarity, cards: [] }
                : READY })
        })
        const { events } = renderDig({ route: '/dig?genre=CLASSICAL&familiarity=familiar' })

        expect(await screen.findByRole('heading', { name: '이 조건으로 고를 곡이 아직 없습니다' })).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/dig/session', { params: { genre: 'CLASSICAL', familiarity: 'FAMILIAR' } })
        expect(await screen.findByRole('radio', { name: '클래식' })).toHaveAttribute('aria-checked', 'true')

        await events.click(screen.getByRole('radio', { name: '내 취향' }))

        expect(await screen.findByRole('heading', { name: '오늘 디깅 2곡을 준비했습니다.' })).toBeInTheDocument()
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: {} })

        await events.click(screen.getByRole('radio', { name: '직접 고르기' }))

        expect(await screen.findByRole('heading', { name: '이 조건으로 고를 곡이 아직 없습니다' })).toBeInTheDocument()
        expect(api.get).toHaveBeenLastCalledWith('/api/dig/session', { params: { genre: 'CLASSICAL', familiarity: 'FAMILIAR' } })
    })

    it('아티스트 시드의 곡을 모으는 중이면 2.5초마다 여섯 번까지 다시 묻고, 그래도 없으면 내 취향 디깅을 권함', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        const preparing = { status: 'PREPARING', seedArtist: { name: '혁오', itunesArtistId: 9 }, genre: null, familiarity: null, cards: [] }
        mockSession(preparing)
        renderDig({ route: '/dig?seed=artist:9' })

        expect(await screen.findByText('잠시만 기다려 주세요.')).toBeInTheDocument()
        for (let i = 0; i < 6; i += 1) {
            await act(async () => { vi.advanceTimersByTime(2600) })
        }

        expect(await screen.findByRole('link', { name: '내 취향으로 디깅하기' })).toHaveAttribute('href', '/dig')
        expect(api.get).toHaveBeenCalledTimes(7)
        expect(api.get).toHaveBeenCalledWith('/api/dig/session', { params: { seed: 'artist:9' } })
    })

    it('모으는 중에 비슷한 아티스트 곡이 모이면 바로 준비 화면으로 넘어감', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        const seedArtist = { name: '혁오', itunesArtistId: 9 }
        mockSession(
            { status: 'PREPARING', seedArtist, genre: null, familiarity: null, cards: [] },
            { status: 'READY', seedArtist, genre: null, familiarity: null, cards: [SIMILAR] },
        )
        renderDig({ route: '/dig?seed=artist:9' })

        expect(await screen.findByText('잠시만 기다려 주세요.')).toBeInTheDocument()
        await act(async () => { vi.advanceTimersByTime(2600) })

        expect(await screen.findByRole('heading', { name: '혁오와 비슷한 아티스트의 1곡을 준비했습니다.' })).toBeInTheDocument()
        expect(screen.queryByText(/다른 근거로 고른 곡/)).toBeNull()
        expect(api.get).toHaveBeenCalledTimes(2)
    })

    it('모으는 동안 대체 카드가 있으면 기다리지 않고 시작할 수 있고, 시작한 뒤에는 더 묻지 않음', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        const seedArtist = { name: '불고기디스코', itunesArtistId: 9 }
        const labelMate = card(201, '같은 레이블 곡', {
            source: 'LABEL_MATE',
            reason: { seedArtist, seedKind: 'SEED', rating: null, users: [], totalUserCount: 0, list: null, genreLabel: null, label: { name: 'EMA Recordings', kind: 'LABEL' } },
        })
        mockSession({ status: 'PREPARING', seedArtist, genre: null, familiarity: null, cards: [labelMate] })
        const { player } = renderDig({ route: '/dig?seed=artist:9' })

        fireEvent.click(await screen.findByRole('button', { name: '지금 준비된 1곡으로 시작' }))
        await act(async () => { vi.advanceTimersByTime(20000) })

        expect(screen.getByText('불고기디스코와 같은 레이블(EMA Recordings)')).toBeInTheDocument()
        expect(playedIds(player)).toEqual([['201', true]])
        expect(api.get).toHaveBeenCalledTimes(2)
    })

    it('아티스트에서 시작한 디깅의 한 다리 건넌 카드는 거쳐 온 아티스트를 알리고 판단에 시드를 함께 보냄', async () => {
        const seedArtist = { name: '빈지노', itunesArtistId: 9 }
        const secondHop = card(203, '한 다리 건넌 곡', {
            source: 'SIMILAR_OF_SIMILAR',
            reason: { seedArtist, seedKind: 'SEED', rating: null, users: [], totalUserCount: 0, list: null, genreLabel: null, label: null, viaArtist: { name: '다이나믹 듀오', itunesArtistId: 10 } },
        })
        mockSession({ status: 'READY', seedArtist, genre: null, familiarity: null, cards: [secondHop] })
        const { events } = renderDig({ route: '/dig?seed=artist:9' })

        await events.click(await screen.findByRole('button', { name: /디깅 시작/ }))
        expect(screen.getByText('빈지노와 비슷한 다이나믹 듀오에서 이어진 아티스트')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: /담기/ }))
        expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/203', expect.objectContaining({
            action: 'SAVE', source: 'SIMILAR_OF_SIMILAR', seedArtistId: 9, seedKind: 'SEED',
        }))
    })

    it('끝내 모으는 중이어도 대체 카드가 있으면 그 카드로 준비하고 섞인 이유를 알림', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        const seedArtist = { name: '소음발광', itunesArtistId: 9 }
        const genre = card(202, '같은 장르 곡', {
            source: 'GENRE_CATALOG',
            reason: { seedArtist, seedKind: 'SEED', rating: null, users: [], totalUserCount: 0, list: null, genreLabel: 'Korean Indie', label: null },
        })
        mockSession({ status: 'PREPARING', seedArtist, genre: null, familiarity: null, cards: [genre] })
        renderDig({ route: '/dig?seed=artist:9' })

        expect(await screen.findByText('잠시만 기다려 주세요.')).toBeInTheDocument()
        for (let i = 0; i < 6; i += 1) {
            await act(async () => { vi.advanceTimersByTime(2600) })
        }

        expect(await screen.findByRole('heading', { name: '소음발광에서 이어 들을 1곡을 준비했습니다.' })).toBeInTheDocument()
        expect(screen.getByText('비슷한 아티스트 외에 다른 근거로 고른 곡도 함께 담았습니다. 곡마다 고른 이유가 적혀 있습니다.'))
            .toBeInTheDocument()
    })

    it('아티스트 시드에서 고를 곡이 없으면 그 아티스트 기준으로 안내하고 내 취향 디깅을 권함', async () => {
        mockSession({ status: 'EMPTY', seedArtist: { name: '세이수미', itunesArtistId: 9 }, genre: null, familiarity: null, cards: [] })
        renderDig({ route: '/dig?seed=artist:9' })

        expect(await screen.findByRole('heading', { name: '세이수미에서 이어 들을 곡을 아직 찾지 못했습니다' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '내 취향으로 디깅하기' })).toHaveAttribute('href', '/dig')
        expect(screen.queryByRole('link', { name: '선호 장르 설정' })).toBeNull()
    })

    it('세션 조회가 503이면 잠시 뒤 다시 시도하라고 안내함', async () => {
        mockSession(Object.assign(new Error('unavailable'), { response: { status: 503 } }))
        renderDig()

        expect(await screen.findByText('지금은 미리듣기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    })

    it('담은 곡 탭에서 곡을 빼면 넘기기로 바꾸고, 안내의 되돌리기로 다시 담음', async () => {
        const saved = {
            content: [
                { song: SIMILAR.song, inListenLater: false, savedAt: '2026-12-08T10:00:00' },
                { song: CHART.song, inListenLater: true, savedAt: '2026-12-07T10:00:00' },
            ],
            last: true,
        }
        api.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/dig/saved' ? saved : {} }))
        const { events } = renderDig({ route: { pathname: '/dig/saved', key: 'saved-remove' } })

        expect(await screen.findByRole('link', { name: '첫 번째 곡' })).toBeInTheDocument()
        expect(screen.getByRole('tab', { name: '담은 곡' })).toHaveAttribute('aria-selected', 'true')
        expect(api.get).toHaveBeenCalledWith('/api/dig/saved', expect.objectContaining({ params: { page: 0, size: 24 } }))
        expect(screen.getByRole('button', { name: '두 번째 곡 나중에 듣기' })).toHaveAttribute('aria-pressed', 'true')

        await events.click(screen.getByRole('button', { name: '첫 번째 곡 담은 곡에서 빼기' }))

        expect(api.put).toHaveBeenCalledWith('/api/dig/feedback/101', { action: 'SKIP', source: null })
        await waitFor(() => expect(screen.queryByRole('link', { name: '첫 번째 곡' })).toBeNull())
        expect(screen.getByRole('button', { name: '두 번째 곡 담은 곡에서 빼기' })).toHaveFocus()

        await events.click(await screen.findByRole('button', { name: '되돌리기' }))

        expect(api.put).toHaveBeenLastCalledWith('/api/dig/feedback/101', { action: 'SAVE', source: null })
        expect(await screen.findByRole('link', { name: '첫 번째 곡' })).toBeInTheDocument()
    })

    it('담은 곡에서 나중에 듣기에도 담을 수 있음', async () => {
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/dig/saved' ? { content: [{ song: SIMILAR.song, inListenLater: false, savedAt: null }], last: true } : {},
        }))
        const { events } = renderDig({ route: { pathname: '/dig/saved', key: 'saved-listen-later' } })

        const toggle = await screen.findByRole('button', { name: '첫 번째 곡 나중에 듣기' })
        await events.click(toggle)

        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/song/101')
        await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'))
    })

    describe('이번 주 탭', () => {
        it('묶음이 없으면 탭을 열 때 만들고, 다 들으면 곡마다 판단을 적은 요약을 보여 줌', async () => {
            mockWeekly({ current: { status: 'NONE' }, created: WEEKLY_READY })
            const { events, player } = renderDig({ route: '/dig/weekly' })

            expect(await screen.findByRole('heading', { name: '이번 주 디깅 3곡을 준비했습니다.' })).toBeInTheDocument()
            expect(screen.getByRole('tab', { name: '이번 주' })).toHaveAttribute('aria-selected', 'true')
            expect(api.post).toHaveBeenCalledWith('/api/dig/weekly')
            expect(screen.queryByRole('radiogroup')).toBeNull()

            await events.click(screen.getByRole('button', { name: '디깅 시작' }))
            expect(playedIds(player)).toEqual([['101', true]])
            expect(screen.getByText('이번 주 디깅')).toBeInTheDocument()
            expect(screen.getByText('1 / 3')).toBeInTheDocument()
            // 고를 당시의 근거가 비어도 빈 줄 대신 주간 묶음에 고른 곡이라고 적음
            await events.click(screen.getByRole('button', { name: '담기' }))
            await events.click(await screen.findByRole('button', { name: '넘기기' }))
            expect(await screen.findByText('이번 주 디깅에 고른 곡')).toBeInTheDocument()
            await events.click(screen.getByRole('button', { name: '넘기기' }))

            expect(api.put).toHaveBeenLastCalledWith('/api/dig/feedback/103', expect.objectContaining({ action: 'SKIP', source: 'FRIEND_RATING' }))
            const summary = await screen.findByRole('region', { name: '이번 주 디깅을 모두 들었습니다.' })
            expect(within(summary).getByRole('heading', { name: '이번 주 디깅을 모두 들었습니다.' })).toHaveFocus()
            expect(within(summary).getByText('3곡 중 1곡을 담았습니다.')).toBeInTheDocument()
            const rows = within(summary).getAllByRole('listitem')
            expect(rows.map((row) => row.textContent)).toEqual([
                expect.stringContaining('담음'), expect.stringContaining('넘김'), expect.stringContaining('넘김'),
            ])
            expect(within(summary).queryByRole('button', { name: '한 번 더' })).toBeNull()
            expect(within(summary).getByRole('link', { name: '내 취향으로 더 디깅하기' })).toHaveAttribute('href', '/dig')
            expect(api.get).not.toHaveBeenCalledWith('/api/dig/session', expect.anything())
        })

        it('판단한 곡이 있으면 남은 곡부터 이어 듣고 번호도 이어 셈', async () => {
            mockWeekly({
                current: {
                    ...WEEKLY_READY, total: 4, saved: 1, skipped: 1, cards: [FRIEND],
                    items: [item(SIMILAR, 'SAVED'), item(CHART, 'SKIPPED'), item(FRIEND, 'PENDING'), item(card(104, '네 번째 곡'), 'UNAVAILABLE')],
                    previous: { weekStart: '2026-11-30', total: 15, saved: 5, rated: 2 },
                },
            })
            const { events, player } = renderDig({ route: '/dig/weekly' })

            expect(await screen.findByRole('heading', { name: '이번 주 디깅 4곡 중 2곡이 남았습니다.' })).toBeInTheDocument()
            expect(screen.getByText('그중 1곡은 지금 미리듣기가 없어 들을 수 없습니다.')).toBeInTheDocument()
            expect(screen.getByText('지난주에는 15곡 중 5곡을 담고 2곡을 평가했습니다.')).toBeInTheDocument()
            expect(api.post).not.toHaveBeenCalled()

            await events.click(screen.getByRole('button', { name: '이어서 듣기' }))
            expect(playedIds(player)).toEqual([['103', true]])
            expect(screen.getByText('3 / 4')).toBeInTheDocument()

            await events.click(screen.getByRole('button', { name: '담기' }))
            const summary = await screen.findByRole('region', { name: '이번 주 디깅을 모두 들었습니다.' })
            expect(within(summary).getByText('4곡 중 2곡을 담았습니다.')).toBeInTheDocument()
            expect(within(summary).getAllByRole('listitem').at(-1)).toHaveTextContent('미리듣기 없음')
        })

        it('이미 다 들었으면 탭의 포커스를 옮기지 않고 요약만 보여 줌', async () => {
            mockWeekly({
                current: {
                    ...WEEKLY_READY, status: 'DONE', saved: 1, rated: 1, skipped: 1, cards: [],
                    items: [item(SIMILAR, 'SAVED'), item(CHART, 'RATED'), item(FRIEND, 'SKIPPED')],
                },
            })
            renderDig({ route: '/dig/weekly' })

            const summary = await screen.findByRole('region', { name: '이번 주 디깅을 모두 들었습니다.' })
            expect(within(summary).getByText('3곡 중 1곡을 담고 1곡을 평가했습니다.')).toBeInTheDocument()
            expect(within(summary).getByText('평가함')).toBeInTheDocument()
            expect(within(summary).getByText('다음 주간 디깅은 월요일에 준비됩니다.')).toBeInTheDocument()
            expect(within(summary).getByRole('heading', { name: '이번 주 디깅을 모두 들었습니다.' })).not.toHaveFocus()
        })

        it('후보가 모자라 만들지 못하면 부족하다고 안내하고 내 취향 디깅을 권함', async () => {
            mockWeekly({ current: { status: 'NONE' }, created: { status: 'NONE', reason: 'NOT_ENOUGH' } })
            renderDig({ route: '/dig/weekly' })

            expect(await screen.findByRole('heading', { name: '이번 주 디깅을 만들 곡이 아직 부족합니다' })).toBeInTheDocument()
            expect(screen.getByRole('link', { name: '내 취향으로 디깅하기' })).toHaveAttribute('href', '/dig')
        })

        it('이메일 인증 전이라 만들지 못하면 다시 시도 대신 인증을 안내함', async () => {
            const forbidden = Object.assign(new Error('forbidden'), { response: { status: 403, data: { code: 'EMAIL_NOT_VERIFIED' } } })
            mockWeekly({ current: { status: 'NONE' }, created: forbidden })
            renderDig({ route: '/dig/weekly' })

            expect(await screen.findByRole('heading', { name: '이메일 인증을 마치면 이번 주 디깅을 받을 수 있습니다' })).toBeInTheDocument()
            expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull()
        })

        it('조회에 실패하면 다시 시도할 수 있음', async () => {
            mockWeekly({ current: new Error('network') })
            const { events } = renderDig({ route: '/dig/weekly' })

            expect(await screen.findByText('이번 주 디깅을 불러오지 못했습니다.')).toBeInTheDocument()
            mockWeekly({ current: WEEKLY_READY })
            await events.click(screen.getByRole('button', { name: '다시 시도' }))
            expect(await screen.findByRole('heading', { name: '이번 주 디깅 3곡을 준비했습니다.' })).toBeInTheDocument()
        })
    })

    it('진행 중 조건 바꾸기 버튼을 누르면 재생을 멈추고 조건 선택 도구를 다시 표시함', async () => {
        mockSession(READY)
        const { events, player } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        expect(screen.queryByRole('radiogroup', { name: '디깅 방식' })).toBeNull()
        await events.click(screen.getByRole('button', { name: '조건 바꾸기' }))

        expect(player.stopHidden).toHaveBeenCalled()
        expect(screen.getByRole('radiogroup', { name: '디깅 방식' })).toBeInTheDocument()
    })

    describe('하던 판 이어 듣기', () => {
        const SEEDED = { ...READY, seedArtist: { name: '검정치마', itunesArtistId: 555 }, cards: [SIMILAR, CHART, FRIEND] }
        const CARDS = { ...READY, cards: [SIMILAR, CHART, FRIEND] }

        // 첫 곡을 담고 화면을 떠남
        const leaveAfterOne = async (route, session) => {
            mockSession(session)
            const first = renderDig({ route })
            await first.events.click(await screen.findByRole('button', { name: '디깅 시작' }))
            await first.events.click(screen.getByRole('button', { name: '담기' }))
            first.unmount()
            api.get.mockClear()
        }

        it('아티스트에서 시작한 판은 조건 없이 들어와도 그 아티스트의 멈춘 카드부터 이어 들음', async () => {
            await leaveAfterOne('/dig?seed=artist:555', SEEDED)

            const { events, player, getLocation } = renderDig()

            expect(await screen.findByRole('heading', { name: '검정치마에서 시작한 디깅 · 2 / 3' })).toBeInTheDocument()
            expect(getLocation()).toMatchObject({ pathname: '/dig', search: '?seed=artist%3A555' })
            expect(sessionCalls()).toHaveLength(0)
            await events.click(screen.getByRole('button', { name: '이어서 듣기' }))
            expect(playedIds(player)).toEqual([['102', true]])
            expect(screen.getByText('2 / 3')).toBeInTheDocument()
            expect(screen.getByText('담은 곡', { selector: 'p' })).toHaveTextContent('담은 곡 1')
        })

        it('내 취향으로 새로 디깅을 누르면 하던 판을 지우고 새 묶음을 받음', async () => {
            await leaveAfterOne('/dig?seed=artist:555', SEEDED)
            mockSession(READY)
            const { events, getLocation } = renderDig()

            await events.click(await screen.findByRole('button', { name: '내 취향으로 새로 디깅' }))

            expect(await screen.findByRole('heading', { name: '오늘 디깅 2곡을 준비했습니다.' })).toBeInTheDocument()
            expect(getLocation().search).toBe('')
            expect(sessionCalls()).toHaveLength(1)
        })

        it('다른 아티스트에서 들어오면 하던 판 대신 그 아티스트로 시작', async () => {
            await leaveAfterOne('/dig?seed=artist:555', SEEDED)
            mockSession({ ...SEEDED, seedArtist: { name: '혁오', itunesArtistId: 9 }, cards: [SIMILAR, SIMILAR] })

            renderDig({ route: '/dig?seed=artist:9' })

            expect(await screen.findByRole('heading', { name: '혁오와 비슷한 아티스트의 2곡을 준비했습니다.' })).toBeInTheDocument()
        })

        it('조건 바꾸기로 멈추면 멈춘 카드부터 잇거나 새로 받을 수 있고, 조건을 바꾸면 하던 판을 잊음', async () => {
            mockSession(CARDS)
            const { events, player, getLocation } = renderDig()
            await events.click(await screen.findByRole('button', { name: '디깅 시작' }))
            await events.click(screen.getByRole('button', { name: '넘기기' }))
            await events.click(screen.getByRole('button', { name: '조건 바꾸기' }))

            expect(screen.getByRole('heading', { name: '내 취향 · 2 / 3' })).toBeInTheDocument()
            await events.click(screen.getByRole('button', { name: '이어서 듣기' }))
            expect(playedIds(player).at(-1)).toEqual(['102', true])

            await events.click(screen.getByRole('button', { name: '조건 바꾸기' }))
            await events.click(screen.getByRole('radio', { name: '직접 고르기' }))
            await waitFor(() => expect(getLocation().search).toBe('?familiarity=NEW'))
            expect(sessionStorage.getItem('wavespace_dig_resume')).toBeNull()
        })

        it('다 넘긴 판과 다른 회원의 판은 이어 듣지 않음', async () => {
            mockSession({ ...SEEDED, cards: [SIMILAR] })
            const first = renderDig({ route: '/dig?seed=artist:555' })
            await first.events.click(await screen.findByRole('button', { name: '디깅 시작' }))
            await first.events.click(screen.getByRole('button', { name: '담기' }))
            expect(sessionStorage.getItem('wavespace_dig_resume')).toBeNull()
            first.unmount()

            await leaveAfterOne('/dig?seed=artist:555', SEEDED)
            mockSession(READY)
            renderDig({ user: { ...USER, id: 8 } })
            expect(await screen.findByRole('heading', { name: '오늘 디깅 2곡을 준비했습니다.' })).toBeInTheDocument()
        })
    })

    describe('홈에서 미리 고른 판', () => {
        const PREPARED = { ...READY, cards: [FRIEND, CHART, SIMILAR] }

        beforeEach(() => {
            localStorage.clear()
            sessionStorage.clear()
        })

        it('조건 없이 들어오면 다시 받지 않고 홈에 보인 첫 곡부터 시작하며, 시작하면 미리 고른 판을 비움', async () => {
            savePreparedDig(USER.id, PREPARED)
            mockSession(READY)
            const { events, player } = renderDig()

            expect(await screen.findByRole('heading', { name: '오늘 디깅 3곡을 준비했습니다.' })).toBeInTheDocument()
            expect(screen.queryByRole('button', { name: '새로 디깅하기' })).toBeNull()
            await events.click(screen.getByRole('button', { name: '디깅 시작' }))

            expect(playedIds(player)).toEqual([['103', true]])
            expect(sessionCalls()).toHaveLength(0)
            expect(localStorage.getItem('wavespace_dig_prepared')).toBeNull()
        })

        it('조건을 고르면 그 조건으로 새로 받음', async () => {
            savePreparedDig(USER.id, PREPARED)
            mockPickedSession()
            const { events } = renderDig()

            await events.click(await screen.findByRole('radio', { name: '직접 고르기' }))

            await waitFor(() => expect(sessionCalls().map(([, config]) => config.params)).toEqual([{ familiarity: 'NEW' }]))
        })

        it.each([
            ['아티스트에서 들어오면', '/dig?seed=artist:9', USER],
            ['다른 회원이면', '/dig', { ...USER, id: 8 }],
        ])('%s 쓰지 않음', async (_, route, user) => {
            savePreparedDig(USER.id, PREPARED)
            mockSession(READY)
            renderDig({ route, user })

            expect(await screen.findByRole('heading', { name: /2곡을 준비했습니다/ })).toBeInTheDocument()
            expect(sessionCalls()).toHaveLength(1)
        })

        it('날짜가 바뀌거나 로그아웃하면 쓰지 않음', () => {
            vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T14:00:00Z') })
            savePreparedDig(USER.id, PREPARED)
            expect(readPreparedDig(USER.id)?.session.cards).toHaveLength(3)

            // 한국 시간 자정이 지남
            vi.setSystemTime(new Date('2026-12-22T15:30:00Z'))
            expect(readPreparedDig(USER.id)).toBeNull()

            savePreparedDig(USER.id, PREPARED)
            window.dispatchEvent(new Event(SESSION_CLEARED_EVENT))
            expect(readPreparedDig(USER.id)).toBeNull()
        })
    })

    it('판단 저장이 실패하기 전에 화면을 벗어나면 숨겨진 오디오를 다시 재생하지 않음', async () => {
        mockSession(READY)
        let rejectSave
        api.put.mockImplementationOnce(() => new Promise((_, reject) => { rejectSave = reject }))
        const { events, player, unmount } = renderDig()
        await events.click(await screen.findByRole('button', { name: '디깅 시작' }))

        await events.click(screen.getByRole('button', { name: '담기' }))
        const playCountBeforeUnmount = player.play.mock.calls.length
        unmount()

        await act(async () => {
            rejectSave(new Error('network'))
            await Promise.resolve()
        })

        expect(player.play).toHaveBeenCalledTimes(playCountBeforeUnmount)
    })
})
