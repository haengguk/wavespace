import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectClosed, expectShown } from './chartTestUtils'
import { describe, expect, it } from 'vitest'
import BarSeries from './BarSeries'
import BarList from './BarList'
import CohortTable from './CohortTable'

const days = (values) => values.map((value, index) => ({ date: `2026-12-0${index + 1}`, value }))

describe('BarSeries', () => {
    it('요약 문장에 기간 합계와 가장 많은 날을 담고 같은 값의 표를 둠', () => {
        render(<BarSeries title="가입" points={days([0, 2, 1])} noun="명" periodLabel="최근 7일" emptyText="없음" />)

        expect(screen.getByRole('img', { name: '가입: 최근 7일 동안 3명, 가장 많은 날 12월 2일 2명' })).toBeInTheDocument()
        const rows = within(screen.getByRole('table')).getAllByRole('row')
        expect(rows).toHaveLength(4)
        expect(rows[1]).toHaveTextContent('12월 1일0명')
    })

    it('모두 0이면 막대 대신 빈 문구', () => {
        render(<BarSeries title="글" points={days([0, 0])} noun="개" periodLabel="최근 7일" emptyText="이 기간에 올라온 글이 없습니다" />)

        expect(screen.getByText('이 기간에 올라온 글이 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('img')).not.toBeInTheDocument()
    })

    it('초점이 들어오면 오늘 막대부터 말풍선, 화살표로 옮기고 Esc로 닫음', async () => {
        const user = userEvent.setup()
        render(<BarSeries title="가입" points={days([0, 2, 1])} noun="명" periodLabel="최근 7일" emptyText="없음" />)

        await user.tab()
        expectShown('12월 3일 · 1명')

        await user.keyboard('{ArrowLeft}')
        expectShown('12월 2일 · 2명')

        await user.keyboard('{Escape}')
        expectClosed()
    })

    it('기록 전 날은 0과 구분하고 평균은 기록 있는 날로만 계산', () => {
        render(<BarSeries title="방문 회원" points={days([null, 2, 4])} noun="명" periodLabel="최근 7일" aggregate="average" emptyText="없음" />)

        expect(screen.getByRole('img', { name: /하루 평균 3명/ })).toBeInTheDocument()
        expect(within(screen.getByRole('table')).getByText('기록 전')).toBeInTheDocument()
    })
})

describe('BarList', () => {
    it('비율 목록은 적은 표본이면 n/N, 아니면 백분율과 "N명 중 n명"', () => {
        render(<BarList items={[
            { key: 'a', label: '평가 1개 이상', count: 2, of: 5, ratio: null },
            { key: 'b', label: '온보딩 완료', count: 6, of: 12, ratio: 0.5 },
        ]} />)

        expect(screen.getByText('2/5')).toBeInTheDocument()
        expect(screen.getByText('50%')).toBeInTheDocument()
        expect(screen.getByText('12명 중 6명')).toBeInTheDocument()
    })

    it('덧붙인 글은 비율이 있으면 그 뒤에, 적은 표본이면 혼자 적고 낭독기에도 들려 줌', () => {
        render(<BarList ofNoun="건" items={[
            { key: 'a', label: '비슷한 아티스트', count: 12, of: 30, ratio: 0.4, note: '5명' },
            { key: 'b', label: '같은 하위 장르', count: 1, of: 3, ratio: null, note: '2명' },
        ]} />)

        expect(screen.getByText('30건 중 12건 · 5명')).toBeInTheDocument()
        expect(screen.getByText('(30건 중 12건, 5명)')).toHaveClass('sr-only')
        expect(screen.getByText('2명')).toBeInTheDocument()
        expect(screen.getByText('(2명)')).toHaveClass('sr-only')
    })
})

describe('CohortTable', () => {
    it('셀은 숫자를 늘 적고 오지 않은 주는 기록 없음', () => {
        render(<CohortTable cohorts={[
            { week: '2026-11-23', size: 4, cells: [{ k: 1, returned: 2, ratio: null }] },
            { week: '2026-11-16', size: 10, cells: [{ k: 1, returned: 3, ratio: 0.3 }] },
        ]} />)

        const rows = screen.getAllByRole('row')
        expect(within(rows[1]).getByText('2/4')).toBeInTheDocument()
        expect(within(rows[1]).getAllByText('기록 없음')).toHaveLength(6)
        expect(within(rows[2]).getByText('30%')).toBeInTheDocument()
    })

    it('칸마다 농도 단계와 짝인 글자색', () => {
        render(<CohortTable cohorts={[
            { week: '2026-11-23', size: 10, cells: [{ k: 1, returned: 6, ratio: 0.6 }, { k: 2, returned: 4, ratio: 0.4 }] },
        ]} />)

        expect(screen.getByText('60%').style).toMatchObject({ background: 'var(--mb-heat-4)', color: 'var(--mb-heat-4-ink)' })
        expect(screen.getByText('40%').style).toMatchObject({ background: 'var(--mb-heat-3)', color: 'var(--mb-heat-3-ink)' })
    })
})
