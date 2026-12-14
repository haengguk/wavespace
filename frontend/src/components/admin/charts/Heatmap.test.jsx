import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Heatmap from './Heatmap'

const DAYS = ['월', '화', '수']
const HOURS = ['0시', '1시', '2시', '3시']
const cells = [
    [0, 1, 0, 0],
    [0, 0, 5, 2],
    [3, 0, 0, 0],
]

const renderHeatmap = () => render(
    <Heatmap
        title="요일·시간별 활동"
        cells={cells}
        rowLabels={DAYS}
        columnLabels={HOURS}
        columnMarks={[0, 2]}
        noun="건"
        rowHeading="요일"
        cellLabel={(row, column) => `${DAYS[row]}요일 ${column}시`}
    />,
)

describe('Heatmap', () => {
    it('이름에 합계, 가장 많은 칸, 가장 많은 줄', () => {
        renderHeatmap()

        expect(screen.getByRole('img', {
            name: '요일·시간별 활동: 합계 11건, 가장 많은 칸 화요일 2시 5건, 가장 많은 줄 화 7건',
        })).toBeInTheDocument()
    })

    it('초점이 들어오면 가장 많은 칸부터, 화살표로 위아래·좌우 이동하고 Esc로 닫음', async () => {
        const user = userEvent.setup()
        renderHeatmap()

        await user.tab()
        expect(screen.getByText('화요일 2시 · 5건')).toBeInTheDocument()

        await user.keyboard('{ArrowRight}')
        expect(screen.getByText('화요일 3시 · 2건')).toBeInTheDocument()

        await user.keyboard('{ArrowDown}{Home}')
        expect(screen.getByText('수요일 0시 · 3건')).toBeInTheDocument()

        await user.keyboard('{ArrowDown}')
        expect(screen.getByText('수요일 0시 · 3건')).toBeInTheDocument()

        await user.keyboard('{Escape}')
        expect(screen.queryByText(/수요일 0시/)).not.toBeInTheDocument()
    })

    describe('좁은 화면에서 격자가 넘칠 때', () => {
        // 넘김 칸 300px 안에 행 이름 열 100px + 격자 400px(칸 100px씩)
        beforeEach(() => {
            vi.stubGlobal('ResizeObserver', class {
                constructor(callback) { this.callback = callback }
                observe() { this.callback([]) }
                disconnect() {}
            })
            const isScroller = (element) => element.classList.contains('overflow-x-auto')
            const isGrid = (element) => element.getAttribute('role') === 'img'
            vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function clientWidth() {
                if (isGrid(this)) return 400
                return isScroller(this) ? 300 : 0
            })
            vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function scrollWidth() {
                return isScroller(this) ? 500 : 0
            })
            // 격자 화면 위치는 넘긴 만큼 왼쪽으로 이동
            vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
                const left = isGrid(this) ? 100 - this.closest('.overflow-x-auto').scrollLeft : 0
                return { left, right: left, top: 0, bottom: 0, width: 0, height: 0, x: left, y: 0, toJSON: () => ({}) }
            })
        })

        afterEach(() => {
            vi.restoreAllMocks()
            vi.unstubAllGlobals()
        })

        it('startAtEnd면 처음부터 오른쪽 끝(최근)을 보여 주고, 주지 않으면 왼쪽 그대로', () => {
            const scrolled = vi.spyOn(Element.prototype, 'scrollLeft', 'set')
            const { unmount } = renderHeatmap()
            expect(scrolled).not.toHaveBeenCalled()
            unmount()

            render(<Heatmap title="조치 구성" cells={cells} rowLabels={DAYS} columnLabels={HOURS} startAtEnd />)
            expect(scrolled).toHaveBeenLastCalledWith(500)
        })

        it('키보드로 옮긴 칸을 행 이름 열 오른쪽, 보이는 200px의 가운데로 넘김', async () => {
            const scrolled = vi.spyOn(Element.prototype, 'scrollLeft', 'set')
            const user = userEvent.setup()
            renderHeatmap()

            await user.tab()
            await user.keyboard('{End}')
            // 넷째 칸 가운데 350px - 보이는 폭 절반 100px
            expect(scrolled).toHaveBeenLastCalledWith(250)

            await user.keyboard('{Home}')
            expect(scrolled).toHaveBeenLastCalledWith(-50)
        })
    })

    it('범례는 0과 최댓값 세 구간, 표는 줄마다 칸 값', () => {
        const { container } = renderHeatmap()

        const legend = container.querySelector('[aria-hidden="true"].mt-3')
        expect(within(legend).getAllByText(/건$/).map((item) => item.textContent)).toEqual(['0건', '1건', '2~3건', '4~5건'])
        const table = screen.getByRole('table', { name: '요일·시간별 활동 칸별 값' })
        const row = within(table).getByRole('rowheader', { name: '화' }).closest('tr')
        expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['0', '0', '5', '2'])
    })
})
