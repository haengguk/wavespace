import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import LineSeries from './LineSeries'

const point = (date, value, count = value == null ? 0 : 2) => ({ date, value, count })

describe('LineSeries', () => {
    it('값이 없는 칸에서 선을 끊고 떨어진 점은 점으로, 기준선 이름과 값을 적는다', () => {
        render(
            <LineSeries
                title="평균 별점 추이"
                points={[point('2026-12-10', 4), point('2026-12-11', 3.5), point('2026-12-12', null), point('2026-12-13', 5)]}
                domain={[0, 5]}
                noun="점"
                baseline={{ value: 4, label: '전체 평균' }}
                periodLabel="최근 4일"
                emptyText="없음"
            />,
        )

        const plot = screen.getByRole('img')
        expect(plot).toHaveAccessibleName(/가장 높은 날 12월 13일 5\.0점.*가장 낮은 날 12월 11일 3\.5점.*전체 평균 4\.0점/)
        expect(screen.getByText('전체 평균 4.0점')).toBeInTheDocument()
        // 폭을 재기 전(jsdom)에는 그림 대신 표가 값을 전함
        const table = screen.getByRole('table', { name: /평균 별점 추이 날짜별 값/ })
        expect(within(table).getAllByRole('row')).toHaveLength(5)
        expect(within(table).getByRole('row', { name: /12월 12일/ })).toHaveTextContent('없음')
        expect(plot.querySelector('svg')).toBeNull()
    })

    it('값이 하나도 없으면 빈 문구만', () => {
        render(<LineSeries title="평균" points={[point('2026-12-10', null)]} domain={[0, 5]} periodLabel="최근 1일" emptyText="이 기간에 리뷰가 없습니다" />)
        expect(screen.getByText('이 기간에 리뷰가 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('img')).not.toBeInTheDocument()
    })
})
