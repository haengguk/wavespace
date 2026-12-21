import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import PopularSongs from './PopularSongs'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const PREVIEWS = '/api/music/previews/songs?ids=1,2,3'
const song = (id, extra) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: null, releaseYear: 2026, genre: 'Alternative', averageRating: 0, reviewCount: 0, ...extra })
const SONGS = [song(1, { averageRating: 4.2, reviewCount: 3 }), song(2), song(3, { releaseYear: 0 })]

const playerValue = () => ({
    current: null, playing: false, error: '', play: vi.fn(), toggle: vi.fn(), seek: vi.fn(), close: vi.fn(), stopHidden: vi.fn(),
    isCurrent: () => false, subscribeProgress: () => () => {}, getProgress: () => ({ id: null, current: 0, duration: 0 }), isFullyLoaded: () => false,
})

const renderSongs = (songs, player = playerValue(), popular = {}) => renderWithProviders(
    <PlayerContext.Provider value={player}><PopularSongs popular={{ state: 'ready', songs, title: 'Wavespace 추천 곡', ...popular }} /></PlayerContext.Provider>,
)

describe('PopularSongs', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: [] })
    })

    it('평가가 없는 곡은 별점 대신 연도와 장르, 연도를 모르면 장르만', async () => {
        renderSongs(SONGS)
        expect(await screen.findByText('2026 · 얼터너티브/인디')).toBeInTheDocument()
        expect(screen.getByText('얼터너티브/인디')).toBeInTheDocument()
        expect(screen.getByText('4.2')).toBeInTheDocument()
    })

    it('미리듣기를 한 번에 묶어 조회하고, 있는 곡에만 단추를 두어 보이는 순서로 이어 들음', async () => {
        api.get.mockResolvedValue({ data: [{ itunesTrackId: 1, previewUrl: 'https://example.test/1.m4a' }, { itunesTrackId: 3, previewUrl: 'https://example.test/3.m4a' }] })
        const player = playerValue()
        const { events } = renderSongs(SONGS, player)

        const third = await screen.findByRole('button', { name: '곡 3 미리듣기' })
        expect(screen.getAllByRole('button')).toHaveLength(2)
        expect(api.get.mock.calls.map(([url]) => url)).toEqual([PREVIEWS])
        // 카드 전체를 덮는 제목 링크 안에 넣으면 누를 때 곡 화면으로 넘어감
        expect(third.closest('a')).toBeNull()

        await events.click(third)
        const [queue, index] = player.play.mock.lastCall
        expect(queue.map((item) => item.id)).toEqual(['1', '3'])
        expect(index).toBe(1)
    })

    it('미리듣기를 못 받아도 곡은 그대로 보임', async () => {
        const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
        api.get.mockRejectedValue(new Error('network'))
        renderSongs(SONGS)
        await waitFor(() => expect(api.get).toHaveBeenCalled())
        expect(screen.getByRole('link', { name: '곡 1' })).toBeInTheDocument()
        expect(screen.queryByRole('button')).toBeNull()
        quiet.mockRestore()
    })

    it('추천 곡에는 모두 보기를 두지 않고, 인기 곡이면 순위로 보냄', () => {
        const { unmount } = renderSongs(SONGS)
        expect(screen.getByRole('heading', { name: 'Wavespace 추천 곡' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: /모두 보기/ })).toBeNull()
        unmount()

        renderSongs(SONGS, playerValue(), { title: '인기 곡', to: '/rankings?type=SONG&sort=popular' })
        expect(screen.getByRole('link', { name: '인기 곡 모두 보기' })).toHaveAttribute('href', '/rankings?type=SONG&sort=popular')
    })

    it('받는 동안에는 추천인지 인기인지 모르므로 제목을 적지 않음', () => {
        renderSongs([], playerValue(), { state: 'loading' })
        expect(screen.queryByRole('heading')).toBeNull()
        expect(screen.queryByText('Wavespace 추천 곡')).toBeNull()
    })
})
