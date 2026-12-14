import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import ChartCard from './ChartCard'
import StackedBars from './StackedBars'
import { categoryTone } from './vizColors'

const points = (values) => values.map((value, index) => ({ date: `2026-12-0${index + 1}`, value }))

const series = [
    { key: 'reviews', label: '평가·리뷰', tone: categoryTone(0), points: points([2, 0, 4]) },
    { key: 'posts', label: '글', tone: categoryTone(1), points: points([1, 0, 0]) },
    { key: 'comments', label: '댓글', tone: categoryTone(2), points: points([0, 0, 3]) },
]

describe('StackedBars', () => {
    it('이름에 계열별 기간 합계와 가장 많은 날, 범례에 계열 이름과 합계', () => {
        const { container } = render(<StackedBars title="콘텐츠 생성" series={series} noun="개" periodLabel="최근 3일" />)

        expect(screen.getByRole('img', {
            name: '콘텐츠 생성: 최근 3일 동안 평가·리뷰 6개, 글 1개, 댓글 3개, 가장 많은 날 12월 3일 7개',
        })).toBeInTheDocument()
        const legend = container.querySelector('ul')
        expect(within(legend).getByText('평가·리뷰')).toBeInTheDocument()
        expect(within(legend).getByText('6개')).toBeInTheDocument()
    })

    it('표는 날짜마다 계열 값과 합계', () => {
        render(<StackedBars title="콘텐츠 생성" series={series} noun="개" periodLabel="최근 3일" />)

        const table = screen.getByRole('table', { name: '콘텐츠 생성 날짜별 값' })
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['날짜', '평가·리뷰', '글', '댓글', '합계'])
        const first = within(table).getByRole('rowheader', { name: '12월 1일' }).closest('tr')
        expect(within(first).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['2개', '1개', '0개', '3개'])
    })

    it('초점이 들어오면 마지막 날 말풍선에 계열별 값, 화살표로 옮김', async () => {
        const user = userEvent.setup()
        render(<StackedBars title="콘텐츠 생성" series={series} noun="개" periodLabel="최근 3일" />)

        await user.tab()
        expect(screen.getByText('12월 3일 · 합계 7개')).toBeInTheDocument()

        await user.keyboard('{Home}')
        expect(screen.getByText('12월 1일 · 합계 3개')).toBeInTheDocument()
    })

    it('모든 칸이 0이면 차트 대신 한 줄', () => {
        const empty = series.map((item) => ({ ...item, points: points([0, 0, 0]) }))
        render(<StackedBars title="콘텐츠 생성" series={empty} noun="개" periodLabel="최근 3일" emptyText="이 기간에 만든 콘텐츠가 없습니다" />)

        expect(screen.getByText('이 기간에 만든 콘텐츠가 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('img')).not.toBeInTheDocument()
    })

    it('카드의 표로 보기로 표가 화면에 펼쳐짐', async () => {
        const user = userEvent.setup()
        render(
            <ChartCard title="콘텐츠 생성">
                <StackedBars title="콘텐츠 생성" series={series} noun="개" periodLabel="최근 3일" />
            </ChartCard>,
        )

        expect(screen.getByRole('table').closest('.sr-only')).not.toBeNull()
        await user.click(screen.getByRole('button', { name: '표로 보기' }))
        expect(screen.getByRole('table').closest('.sr-only')).toBeNull()
    })
})
