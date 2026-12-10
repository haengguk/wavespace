import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

// 테스트 설정(css: false)이 CSS 가져오기를 비우므로 원문을 직접 읽음
const INDEX_CSS = readFileSync(resolve(import.meta.dirname, '../../index.css'), 'utf8')

describe('PlayerBar 데스크톱 막대 높이', () => {
    // 터치 기기의 가운데 열: py-1 8px + 44px 단추 + 44px 탐색 막대(.mb-range coarse) = 96px
    it('터치 기기에서는 가운데 열 단추가 44px이고 바 높이 96px에 맞춰 넘치지 않음', () => {
        const { container } = renderBar()

        const grid = container.querySelector('.lg\\:grid')
        expect(grid).toHaveClass('h-[84px]', '[@media(pointer:coarse)]:h-24')
        const middle = grid.children[1]
        expect(middle).toHaveClass('py-1', '[@media(pointer:coarse)]:gap-0')
        for (const name of ['이전 곡', '다음 곡']) {
            const button = within(middle).getByRole('button', { name })
            expect(button).toHaveClass('h-11', '[@media(pointer:fine)]:h-10')
            expect(button.className).not.toMatch(/(^|\s)lg:h-10/)
        }
        expect(within(middle).getByRole('button', { name: '일시정지' })).toHaveClass('[@media(pointer:coarse)]:h-11')
    })

    it('본문·토스트·스크롤 여백이 기대는 --mb-player-h도 터치 기기 데스크톱에서 97px(위 테두리 포함)', () => {
        const rule = INDEX_CSS.match(/@media \(min-width: 1024px\) and \(pointer: coarse\) \{([\s\S]*?)\n\}/)
        expect(rule).not.toBeNull()
        expect(rule[1]).toMatch(/--mb-player-h: calc\(97px \+ env\(safe-area-inset-bottom\)\);/)
        expect(INDEX_CSS).toMatch(/\.mb-range \{ height: 44px; \}/)
    })
})
