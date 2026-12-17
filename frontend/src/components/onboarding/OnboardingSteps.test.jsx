import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { resetGenreCache } from './genreMood'
import StepGenres from './StepGenres'
import StepRate from './StepRate'
import StepTour from './StepTour'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const me = { id: 7, username: '파도', bio: '', avatarPath: null, preferredGenres: ['POP'] }
const GENRES = [{ code: 'KPOP', label: 'K-Pop' }, { code: 'POP', label: '팝' }, { code: 'ROCK', label: '록' }]

describe('온보딩 단계', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        resetGenreCache()
    })

    it('장르 타일은 누를 때마다 켜고 끄며, 광원을 방금 고른 장르 색으로 옮기고 저장할 때 목록 순서대로 보냄', async () => {
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? GENRES : { content: [{ imageUrl: 'https://img.test/100x100bb.jpg' }] } }))
        api.put.mockResolvedValue({ data: { genres: ['KPOP', 'POP'] } })
        const saveRef = { current: null }
        const onGlow = vi.fn()
        const { events } = renderWithProviders(<StepGenres me={me} updateMe={vi.fn()} saveRef={saveRef} dirtyRef={{ current: false }} onGlow={onGlow} />)

        const pop = await screen.findByRole('checkbox', { name: '팝' })
        const kpop = screen.getByRole('checkbox', { name: 'K-Pop' })
        expect(pop).toHaveAttribute('aria-checked', 'true')
        expect(kpop).toHaveAttribute('aria-checked', 'false')
        expect(screen.getByText('1개 선택됨')).toBeInTheDocument()

        await events.click(kpop)
        expect(kpop).toHaveAttribute('aria-checked', 'true')
        expect(screen.getByText('2개 선택됨')).toBeInTheDocument()
        expect(onGlow).toHaveBeenLastCalledWith(['#ec4899', '#f59e0b'])
        // 장르마다 인기 곡 커버를 받아 타일에 얹음(이름은 장르명만 읽힘)
        expect(api.get).toHaveBeenCalledWith('/api/songs/popular?genres=KPOP&size=2&page=0')

        await saveRef.current()
        expect(api.put).toHaveBeenCalledWith('/api/users/me/genres', { genres: ['KPOP', 'POP'] })
    })

    it('J-Pop을 고르면 J-Pop 색으로 광원을 옮기고 K-Pop 다음 순서로 저장함', async () => {
        const genres = [GENRES[0], { code: 'JPOP', label: 'J-Pop' }, ...GENRES.slice(1)]
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? genres : { content: [] } }))
        api.put.mockResolvedValue({ data: { genres: ['KPOP', 'JPOP', 'POP'] } })
        const saveRef = { current: null }
        const onGlow = vi.fn()
        const { events } = renderWithProviders(<StepGenres me={me} updateMe={vi.fn()} saveRef={saveRef} dirtyRef={{ current: false }} onGlow={onGlow} />)

        await events.click(await screen.findByRole('checkbox', { name: 'J-Pop' }))
        expect(onGlow).toHaveBeenLastCalledWith(['#0ea5e9', '#f59e0b'])
        expect(api.get).toHaveBeenCalledWith('/api/songs/popular?genres=JPOP&size=2&page=0')
        await events.click(screen.getByRole('checkbox', { name: 'K-Pop' }))

        await saveRef.current()
        expect(api.put).toHaveBeenCalledWith('/api/users/me/genres', { genres: ['KPOP', 'JPOP', 'POP'] })
    })

    it('바꾼 장르가 없으면 저장 요청을 보내지 않음', async () => {
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? GENRES : { content: [] } }))
        const saveRef = { current: null }
        renderWithProviders(<StepGenres me={me} updateMe={vi.fn()} saveRef={saveRef} dirtyRef={{ current: false }} />)
        await screen.findByRole('checkbox', { name: '팝' })

        await saveRef.current()
        expect(api.put).not.toHaveBeenCalled()
    })

    it('디깅 카드는 다른 카드와 겹치지 않는 커버 다섯 장을 펼치고 가운데 곡을 듣는 모습을 보임', async () => {
        const songs = Array.from({ length: 16 }, (_, index) => ({ id: index, title: `곡 ${index}`, artist: '가수', imageUrl: `https://img.test/${index}/100x100bb.jpg` }))
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? GENRES : url.startsWith('/api/songs') ? { content: songs } : [] }))
        const { container } = renderWithProviders(<StepTour me={me} onLeave={vi.fn()} />)

        await waitFor(() => expect(container.querySelectorAll('.mb-cover-arc img')).toHaveLength(5))
        expect([...container.querySelectorAll('.mb-cover-arc img')].map((img) => img.getAttribute('src')))
            .toEqual([7, 8, 9, 10, 11].map((index) => `https://img.test/${index}/300x300bb.jpg`))
        expect(screen.getByText('곡 7')).toBeInTheDocument()
    })

    it('둘러보기는 실제 글을 긁어오지 않고 고른 장르를 엮어 보이며, 이동 단추는 온보딩을 마치는 흐름으로 감', async () => {
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? GENRES : url.startsWith('/api/songs') ? { content: [] } : [] }))
        const onLeave = vi.fn()
        const { events } = renderWithProviders(<StepTour me={me} onLeave={onLeave} />)

        expect(screen.getByRole('heading', { level: 1, name: '파도님의 음악 공간이 준비됐어요' })).toBeInTheDocument()
        expect(await screen.findByRole('list', { name: '고른 장르' })).toHaveTextContent('팝')
        expect(api.get.mock.calls.some(([url]) => url.startsWith('/api/board'))).toBe(false)
        await events.click(screen.getByRole('link', { name: '리스트' }))
        expect(onLeave).toHaveBeenCalledWith('/lists')
    })

    it('마무리 화면의 평가 수는 평가 단계와 같은 전체 곡 수이고, 표지만 다섯 장까지 겹쳐 보임', async () => {
        const song = (id, extra = {}) => ({ id, rating: 4, songItunesTrackId: id, songImageUrl: `https://img.test/${id}/100x100bb.jpg`, ...extra })
        const reviews = [
            ...[1, 2, 3, 4, 5, 6].map((id) => song(id)),
            song(7, { songImageUrl: null }),
            song(8, { id: 80 }),
            song(8, { id: 81 }),
            song(9, { rating: 0 }),
            { id: 90, rating: 5, albumItunesCollectionId: 900, songItunesTrackId: null, songImageUrl: null },
        ]
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? GENRES : url === '/api/users/me/reviews' ? reviews : { content: [], last: true } }))

        const { container, unmount } = renderWithProviders(<StepTour me={me} onLeave={vi.fn()} />)
        expect(await screen.findByText('8곡 평가')).toBeInTheDocument()
        expect([...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual([1, 2, 3, 4, 5].map((id) => `https://img.test/${id}/300x300bb.jpg`))
        unmount()

        renderWithProviders(<StepRate me={me} />)
        expect(await screen.findByText(/^8곡 평가함/)).toBeInTheDocument()
    })

    it('커버가 있는 곡이 없어도 평가 수는 보이고, 평가가 없으면 묶음 자체가 없음', async () => {
        let reviews = [{ id: 1, rating: 3.5, songItunesTrackId: 11, songImageUrl: null }]
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/genres') ? GENRES : url === '/api/users/me/reviews' ? reviews : { content: [] } }))
        const { container, unmount } = renderWithProviders(<StepTour me={me} onLeave={vi.fn()} />)

        expect(await screen.findByText('1곡 평가')).toBeInTheDocument()
        expect(container.querySelector('img')).toBeNull()
        unmount()

        reviews = []
        renderWithProviders(<StepTour me={me} onLeave={vi.fn()} />)
        await screen.findByRole('list', { name: '고른 장르' })
        expect(screen.queryByText(/곡 평가$/)).not.toBeInTheDocument()
    })

    it('첫 평가는 세 곡까지 게이지를 채우고 다 채우면 완료로 알림', async () => {
        const rated = [1, 2, 3].map((id) => ({ id, rating: 4, songItunesTrackId: id }))
        api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/api/users/me/reviews') ? rated : { content: [], last: true } }))
        renderWithProviders(<StepRate me={me} />)

        expect(await screen.findByText('취향 분석 준비 완료!')).toBeInTheDocument()
        expect(screen.getByRole('progressbar', { name: '첫 평가 진행' })).toHaveAttribute('aria-valuenow', '3')
    })
})
