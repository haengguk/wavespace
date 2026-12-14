import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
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

    it('범례는 0과 최댓값 세 구간, 표는 줄마다 칸 값', () => {
        const { container } = renderHeatmap()

        const legend = container.querySelector('[aria-hidden="true"].mt-3')
        expect(within(legend).getAllByText(/건$/).map((item) => item.textContent)).toEqual(['0건', '1건', '2~3건', '4~5건'])
        const table = screen.getByRole('table', { name: '요일·시간별 활동 칸별 값' })
        const row = within(table).getByRole('rowheader', { name: '화' }).closest('tr')
        expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['0', '0', '5', '2'])
    })
})
