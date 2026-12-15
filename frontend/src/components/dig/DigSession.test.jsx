import { screen } from '@testing-library/react'
import { useSearchParams } from 'react-router-dom'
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

// 화면의 조건 도구 대신 주소의 친숙도만 바꾸는 단추
function Picker() {
    const [, setSearchParams] = useSearchParams()
    return <button type="button" onClick={() => setSearchParams({ familiarity: 'FAMILIAR' })}>조건 바꾸기</button>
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

    it('조회에 실패한 뒤 다른 조건을 고르면 응답을 기다리는 동안 이전 오류 대신 불러오는 중으로 알리고 고른 단추의 초점 유지', async () => {
        fetchDigSession.mockRejectedValueOnce(new Error('boom')).mockReturnValue(new Promise(() => {}))
        const { events } = renderWithProviders(
            <PlayerContext.Provider value={player}>
                <DigSession picker={<Picker />} />
            </PlayerContext.Provider>,
            { route: '/dig?familiarity=NEW', user: { id: 1, username: 'me' } },
        )
        expect(await screen.findByText('디깅할 곡을 불러오지 못했습니다.')).toBeInTheDocument()

        const pick = screen.getByRole('button', { name: '조건 바꾸기' })
        await events.click(pick)

        expect(screen.queryByText('디깅할 곡을 불러오지 못했습니다.')).toBeNull()
        expect(screen.getByText('곡을 불러오고 있습니다.')).toBeInTheDocument()
        expect(pick).toHaveFocus()
    })
})
