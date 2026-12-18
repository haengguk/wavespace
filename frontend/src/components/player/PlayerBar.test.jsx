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

function renderBar(props) {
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
                {...props}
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

        await events.click(screen.getByRole('button', { name: '첫 곡 가수, 플레이어 펼치기' }))
        const sheet = screen.getByRole('dialog')
        await events.click(within(sheet).getByRole('button', { name: '이 곡 평가하기' }))

        expect(await screen.findByText('평가 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('dialog')).toBe(sheet)
        expect(screen.queryByRole('heading', { name: '평가 남기기' })).not.toBeInTheDocument()
    })

    it('아직 저장되지 않은 곡이면 시트를 닫고 새 평가 창을 엶', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('not found'), { response: { status: 404 } }))
        const { events } = renderBar()

        await events.click(screen.getByRole('button', { name: '첫 곡 가수, 플레이어 펼치기' }))
        await events.click(within(screen.getByRole('dialog')).getByRole('button', { name: '이 곡 평가하기' }))

        expect(await screen.findByRole('heading', { name: '평가 남기기' })).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/songs/itunes/101')
    })
})

describe('PlayerBar 단추 이름표와 오류', () => {
    it('글자 없는 단추는 초점을 받으면 같은 문구의 이름표를 위로 띄우고, 이름표는 낭독기에서 숨김', async () => {
        const next = { ...ITEM, id: '102', title: '다음 노래' }
        const { container, events } = renderBar({ queue: [ITEM, next], index: 0, hasNext: true })
        const desktop = within(container.querySelector('.lg\\:grid'))

        for (const [name, label] of [
            ['이전 곡', '이전 곡'],
            ['다음 곡', '다음 곡'],
            ['재생 목록 (1/2)', '재생 목록'],
            ['반복', '반복'],
            ['음소거', '음소거'],
            ['미리듣기 닫기', '미리듣기 닫기'],
        ]) {
            const button = desktop.getByRole('button', { name })
            expect(button).not.toHaveAttribute('title')
            await events.hover(button)
            const tip = button.parentElement.querySelector('.mb-tooltip')
            expect(tip).toHaveTextContent(label)
            expect(tip).toHaveAttribute('aria-hidden', 'true')
            expect(tip).toHaveAttribute('data-side', 'top')
            await vi.waitFor(() => expect(tip).toHaveAttribute('data-open'))
            await events.unhover(button)
            expect(tip).not.toHaveAttribute('data-open')
        }
    })

    it('재생 목록이 열려 있는 동안에는 그 단추의 이름표를 숨김', async () => {
        const { container, events } = renderBar({ queue: [ITEM, { ...ITEM, id: '102' }], index: 0 })
        const button = within(container.querySelector('.lg\\:grid')).getByRole('button', { name: '재생 목록 (1/2)' })
        const tip = button.parentElement.querySelector('.mb-tooltip')

        await events.click(button)
        await events.unhover(button)
        await events.hover(button)
        await new Promise((resolve) => setTimeout(resolve, 450))
        expect(button).toHaveAttribute('aria-expanded', 'true')
        expect(tip).not.toHaveAttribute('data-open')
    })

    it('축소 막대는 잘리지 않는 짧은 문구를 보이고 온전한 문장은 낭독기와 펼친 시트가 전함', async () => {
        const error = '이 곡의 미리듣기를 불러오지 못했습니다.'
        const { container, events } = renderBar({ error })
        const bar = container.querySelector('.lg\\:hidden.h-14')

        expect(within(bar).getByText('재생하지 못했습니다')).toBeInTheDocument()
        const alert = within(bar).getByRole('alert')
        expect(alert).toHaveTextContent(error)
        expect(alert).toHaveClass('sr-only')
        // 이름이 정해진 단추 안의 글자는 낭독기에 전해지지 않아 알림은 단추 밖
        expect(alert.closest('button')).toBeNull()
        // 문구가 들어갈 폭이 없는 낮은 화면에서 커버 자리에 대신 보이는 아이콘
        expect(bar.querySelector('.mb-player-alert')).toHaveClass('hidden', 'text-mb-danger')

        await events.click(within(bar).getByRole('button', { name: '첫 곡 가수, 플레이어 펼치기' }))
        expect(within(screen.getByRole('dialog')).getByText(error)).toBeVisible()
    })

    it('축소 막대의 단추는 낮은 화면에서 칸을 줄이는 규칙(index.css)이 찾는 표식을 가짐', () => {
        const { container } = renderBar({ hasNext: true })
        const row = container.querySelector('.mb-player-row')
        // 어두운 유리에서는 단추가 흰색이 되므로 아이콘 색도 단추 짝을 따름
        expect(within(row).getByRole('button', { name: '일시정지' })).toHaveClass('mb-player-toggle', 'bg-mb-accent', 'text-mb-accent-ink')
        expect(within(row).getByRole('button', { name: '다음 곡' })).toHaveClass('mb-player-next')
        expect(within(row).getByRole('button', { name: '미리듣기 닫기' })).toHaveClass('mb-player-close')
        expect(row.querySelector('.mb-player-info')).toHaveTextContent('첫 곡')
        expect(row.querySelector('.mb-player-alert')).toBeNull()
    })
})

describe('PlayerBar 소리를 기다리는 동안', () => {
    it('재생 단추는 이름과 크기를 유지한 채 아이콘 자리만 회전 원으로 바꿈', () => {
        const { container } = renderBar({ buffering: true })

        const buttons = screen.getAllByRole('button', { name: '일시정지' })
        expect(buttons).toHaveLength(2)
        buttons.forEach((button) => {
            const icon = button.querySelector('svg')
            expect(icon).toHaveClass('lucide-loader-circle', 'h-5', 'w-5', 'animate-spin', 'motion-reduce:!animate-none')
            expect(button.querySelector('.lucide-pause')).toBeNull()
        })
        expect(buttons[0]).toHaveClass('h-11', 'w-11')
        expect(container.querySelector('[role="status"]')).toBeEmptyDOMElement()
    })

    it('멈춘 곡은 회전 원 대신 재생 아이콘', () => {
        renderBar({ playing: false, buffering: true })
        screen.getAllByRole('button', { name: '재생' }).forEach((button) => {
            expect(button.querySelector('.lucide-play')).not.toBeNull()
            expect(button.querySelector('.animate-spin')).toBeNull()
        })
    })

    it('오래 걸리면 축소·펼친 플레이어의 아티스트 자리에 보이고, 낭독은 열린 쪽의 알림 자리 하나가 맡음', async () => {
        const { events } = renderBar({ buffering: true, slow: true })
        const bar = screen.getByRole('region', { name: '미리듣기 플레이어' })
        expect(within(bar).queryByText('가수')).toBeNull()
        expect(within(bar).getByRole('status')).toHaveTextContent('불러오는 중입니다')

        await events.click(within(bar).getByRole('button', { name: '첫 곡 가수, 플레이어 펼치기' }))
        const sheet = screen.getByRole('dialog')
        expect(within(sheet).queryByText('가수')).toBeNull()
        expect(within(sheet).getByRole('status')).toHaveTextContent('불러오는 중입니다')
        expect(within(sheet).getByRole('button', { name: '일시정지' }).querySelector('.animate-spin')).not.toBeNull()
    })

    it('오류가 나면 기다리는 문구보다 오류를 보임', () => {
        renderBar({ slow: true, error: '이 곡의 미리듣기를 불러오지 못했습니다.' })
        expect(screen.queryByText('불러오는 중입니다')).toBeNull()
        expect(screen.getByText('재생하지 못했습니다')).toBeInTheDocument()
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
