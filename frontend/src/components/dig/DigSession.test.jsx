import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { fetchDigSession } from '../../api/dig'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import DigSession from './DigSession'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../api/dig', async (importOriginal) => ({
    ...(await importOriginal()),
    fetchDigSession: vi.fn(),
}))

const player = {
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

describe('DigSession', () => {
    it('곡을 불러오는 동안은 누를 수 없는 주 단추 대신 상태 문구로 알림', () => {
        fetchDigSession.mockReturnValue(new Promise(() => {}))
        renderWithProviders(
            <PlayerContext.Provider value={player}>
                <DigSession />
            </PlayerContext.Provider>,
            { route: '/dig', user: { id: 1, username: 'me' } },
        )

        expect(screen.getByText('곡을 불러오고 있습니다.')).toHaveAttribute('role', 'status')
        expect(screen.queryByRole('button')).toBeNull()
    })
})
