import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import { WeeklySummary } from './DigWeekly'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

function createPlayer() {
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

const itemOf = (id, title, state) => ({
    song: { itunesTrackId: id, title, artist: '가수', imageUrl: null },
    state,
    rating: 0,
})

describe('WeeklySummary', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('행 재생 단추는 그 곡의 미리듣기 주소로 조회해 재생', async () => {
        const previewUrl = 'https://example.test/101.m4a'
        api.get.mockResolvedValue({
            status: 200,
            data: { itunesTrackId: 101, title: '첫 곡', artist: '가수', imageUrl: null, previewUrl },
        })
        const player = createPlayer()
        const { events } = renderWithProviders(
            <PlayerContext.Provider value={player}>
                <WeeklySummary total={2} items={[itemOf(101, '첫 곡', 'SAVED'), itemOf(102, '둘째 곡', 'SKIPPED')]} />
            </PlayerContext.Provider>,
        )

        await events.click(screen.getByRole('button', { name: '첫 곡 미리듣기' }))

        expect(api.get).toHaveBeenCalledWith('/api/music/previews/songs/101')
        expect(api.get).not.toHaveBeenCalledWith(undefined)
        await waitFor(() => expect(player.play).toHaveBeenCalled())
        expect(player.play.mock.calls[0][0][0]).toMatchObject({ previewUrl })
    })

    it('별점·상태는 곡명과 같은 칸에 두어 640px 미만에서 곡명 아래 줄로 내려감', () => {
        renderWithProviders(
            <PlayerContext.Provider value={createPlayer()}>
                <WeeklySummary total={1} items={[{ ...itemOf(301, '평가한 곡', 'RATED'), rating: 4.5 }]} />
            </PlayerContext.Provider>,
        )

        const column = screen.getByRole('link', { name: '평가한 곡' }).parentElement.parentElement
        expect(column).toHaveClass('flex-col', 'sm:flex-row')
        expect(column).toContainElement(screen.getByText('평가함'))
        expect(column).toHaveTextContent('내 별점4.5')
        expect(column.closest('li')).toContainElement(screen.getByRole('button', { name: '평가한 곡 미리듣기' }))
        expect(column).not.toContainElement(screen.getByRole('button', { name: '평가한 곡 미리듣기' }))
    })

    it('미리듣기 없는 곡은 재생 단추 없음', () => {
        renderWithProviders(
            <PlayerContext.Provider value={createPlayer()}>
                <WeeklySummary total={1} items={[itemOf(201, '없는 곡', 'UNAVAILABLE')]} />
            </PlayerContext.Provider>,
        )

        expect(screen.getByText('미리듣기 없음')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /없는 곡 미리듣기/ })).not.toBeInTheDocument()
    })
})
