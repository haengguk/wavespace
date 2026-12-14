import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import ChartCard, { ChartTable } from './ChartCard'

const SignupTable = () => (
    <ChartTable
        caption="가입 날짜별 값"
        columns={['날짜', '값']}
        rows={[{ key: '2026-12-01', cells: ['12월 1일', '2명'] }, { key: '2026-12-02', cells: ['12월 2일', '0명'] }]}
    />
)

describe('ChartCard', () => {
    it('머리에 제목과 보조 값, 바닥에 해석 한 줄', () => {
        render(<ChartCard title="가입" meta="합계 2명" note="첫날에 몰림"><SignupTable /></ChartCard>)

        expect(screen.getByRole('heading', { name: '가입' })).toBeInTheDocument()
        expect(screen.getByText('합계 2명')).toBeInTheDocument()
        expect(screen.getByText('첫날에 몰림')).toBeInTheDocument()
    })

    it('표는 처음부터 낭독기에 있고 "표로 보기"는 화면에만 펼침', async () => {
        const user = userEvent.setup()
        render(<ChartCard title="가입"><SignupTable /></ChartCard>)

        const table = screen.getByRole('table', { name: '가입 날짜별 값' })
        expect(table.closest('.sr-only')).not.toBeNull()
        expect(screen.getAllByRole('row')).toHaveLength(3)

        await user.click(screen.getByRole('button', { name: '표로 보기' }))

        expect(screen.getByRole('button', { name: '표 접기' })).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByRole('table', { name: '가입 날짜별 값' }).closest('.sr-only')).toBeNull()
        expect(screen.getByRole('rowheader', { name: '12월 1일' })).toBeInTheDocument()
    })

    it('펼친 표는 높이를 묶은 스크롤 영역에서 머리 줄·첫 열을 고정하고, 단추는 카드 본문을 가리킴', async () => {
        const user = userEvent.setup()
        render(<ChartCard title="가입"><SignupTable /></ChartCard>)

        await user.click(screen.getByRole('button', { name: '표로 보기' }))

        const region = screen.getByRole('region', { name: '가입 날짜별 값' })
        expect(region).toHaveClass('max-h-80', 'overflow-auto')
        expect(region).toHaveAttribute('tabindex', '0')
        expect(screen.getByRole('columnheader', { name: '날짜' })).toHaveClass('sticky', 'top-0', 'left-0')
        expect(screen.getByRole('rowheader', { name: '12월 1일' })).toHaveClass('sticky', 'left-0')
        const controls = screen.getByRole('button', { name: '표 접기' }).getAttribute('aria-controls')
        expect(document.getElementById(controls)).toContainElement(region)
    })

    it('표가 없는 카드(빈 상태 등)는 단추 없이 낭독기 전용 표만', () => {
        render(<ChartCard title="가입" table={false}><SignupTable /></ChartCard>)

        expect(screen.queryByRole('button')).not.toBeInTheDocument()
        expect(screen.getByRole('table').closest('.sr-only')).not.toBeNull()
    })

    it('카드 밖에서 쓴 표는 늘 낭독기 전용', () => {
        render(<SignupTable />)

        expect(screen.getByRole('table').closest('.sr-only')).not.toBeNull()
    })
})
