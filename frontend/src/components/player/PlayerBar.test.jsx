import { screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import PlayerBar from './PlayerBar'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))

const ME = { id: 1, username: 'me' }
const ITEM = { id: '101', title: '첫 곡', artist: '가수', cover: null, to: '/songs/101' }

function renderBar() {
    const player = { subscribeProgress: () => () => {}, getProgress: () => IDLE_PROGRESS }
    return renderWithProviders(
        <PlayerContext.Provider value={player}>
            <PlayerBar
                item={ITEM}
                queue={[ITEM]}
                playing
                hasNext={false}
                repeat={false}
                volume={1}
                muted={false}
                onToggle={vi.fn()}
                onPrev={vi.fn()}
                onNext={vi.fn()}
                onSeek={vi.fn()}
                onToggleRepeat={vi.fn()}
                onVolume={vi.fn()}
                onToggleMute={vi.fn()}
                onClose={vi.fn()}
            />
        </PlayerContext.Provider>,
        { user: ME },
    )
}

describe('PlayerBar 모바일 시트 평가', () => {
    // 평가 창은 지연 로딩이라 첫 import가 부하 중 기본 대기 시간(1초)을 넘길 수 있어 미리 불러 둠
    beforeAll(() => import('../ui/ReviewDialog'))

    beforeEach(() => {
        api.get.mockReset()
    })

    it('평가 정보 조회 실패 시 시트를 연 채 오류를 알리고 새 평가 창은 열지 않음', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('server'), { response: { status: 500 } }))
        const { events } = renderBar()

        await events.click(screen.getByRole('button', { name: '첫 곡 플레이어 펼치기' }))
        const sheet = screen.getByRole('dialog')
        await events.click(within(sheet).getByRole('button', { name: '이 곡 평가하기' }))

        expect(await screen.findByText('평가 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('dialog')).toBe(sheet)
        expect(screen.queryByRole('heading', { name: '평가 남기기' })).not.toBeInTheDocument()
    })

    it('아직 저장되지 않은 곡이면 시트를 닫고 새 평가 창을 엶', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('not found'), { response: { status: 404 } }))
        const { events } = renderBar()

        await events.click(screen.getByRole('button', { name: '첫 곡 플레이어 펼치기' }))
        await events.click(within(screen.getByRole('dialog')).getByRole('button', { name: '이 곡 평가하기' }))

        expect(await screen.findByRole('heading', { name: '평가 남기기' })).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/songs/itunes/101')
    })
})
