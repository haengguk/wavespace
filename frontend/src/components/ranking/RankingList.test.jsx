import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import RankingList from './RankingList'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const item = (rank, extra = {}) => ({ rank, type: 'SONG', itunesId: rank, title: `곡 ${rank}`, artist: '가수', imageUrl: null, releaseYear: 2020, averageRating: 4.5, ratingCount: 3, ...extra })
const preview = (id) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: null, previewUrl: `https://p/${id}.m4a` })
const previewCalls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/music/previews'))

function renderList(items) {
    const player = {
        current: null, playing: false, error: '', play: vi.fn(), toggle: vi.fn(), seek: vi.fn(), close: vi.fn(), stopHidden: vi.fn(),
        isCurrent: () => false, subscribeProgress: () => () => {}, getProgress: () => IDLE_PROGRESS,
    }
    const view = renderWithProviders(<PlayerContext.Provider value={player}><RankingList items={items} /></PlayerContext.Provider>)
    return { ...view, player }
}

it('제목 아래 아티스트 링크의 넓힌 눌림 영역을 말줄임 줄이 자르지 않음', () => {
    api.get.mockResolvedValue({ data: [] })
    renderList([item(4)])
    const link = screen.getByRole('link', { name: '가수' })

    expect(link).toHaveClass('mb-hit-under')
    expect(link.closest('.truncate')).toHaveClass('mb-hit-line')
})

describe('RankingList 미리듣기', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('곡은 한 번에 조회해 누른 순위부터 이어 듣고, 들을 수 없는 곡은 단추가 없음', async () => {
        api.get.mockResolvedValue({ data: [preview(1), preview(3)] })
        const { events, player } = renderList([item(1), item(2), item(3)])

        const rows = screen.getAllByRole('listitem')
        await vi.waitFor(() => expect(within(rows[1]).queryByRole('button')).toBeNull())
        await events.click(within(rows[2]).getByRole('button', { name: '곡 3 미리듣기' }))

        expect(previewCalls()).toEqual(['/api/music/previews/songs?ids=1,2,3'])
        const [queue, start] = player.play.mock.calls[0]
        expect(queue.map((track) => track.id)).toEqual(['1', '3'])
        expect(start).toBe(1)
    })

    it('묶음 조회가 실패하면 누를 때 그 곡만 조회', async () => {
        api.get.mockImplementation((url) => (url.includes('ids=') ? Promise.reject(new Error('fail')) : Promise.resolve({ status: 200, data: preview(1) })))
        const { events, player } = renderList([item(1)])

        await events.click(screen.getByRole('button', { name: '곡 1 미리듣기' }))
        await vi.waitFor(() => expect(player.play).toHaveBeenCalled())
        expect(previewCalls()).toContain('/api/music/previews/songs/1')
    })

    it.each([
        ['앨범', { type: 'ALBUM', itunesId: 50, title: 'OK Computer' }, '/api/music/previews/albums/50'],
        ['아티스트', { type: 'ARTIST', itunesId: 7, title: 'Radiohead', artist: null, releaseYear: null }, '/api/music/previews/artists?name=Radiohead&id=7'],
    ])('%s은(는) 누를 때 대표 곡 하나를 조회해 들음', async (_, extra, url) => {
        api.get.mockResolvedValue({ status: 200, data: preview(9) })
        const { events, player } = renderList([item(1, extra)])

        await events.click(screen.getByRole('button', { name: `${extra.title} 미리듣기` }))
        await vi.waitFor(() => expect(player.play).toHaveBeenCalled())
        expect(previewCalls()).toEqual([url])
    })
})
