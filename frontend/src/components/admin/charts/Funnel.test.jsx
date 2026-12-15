import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Funnel from './Funnel'
import { biggestDrop } from './chartFormat'

const steps = [
    { key: 'signups', label: '가입', value: 12 },
    { key: 'verified', label: '인증', value: 10 },
    { key: 'onboarded', label: '온보딩', value: 5 },
    { key: 'returned', label: '재방문', value: 1, of: 2, note: '가입 7일이 지난 2명 중' },
]

describe('Funnel', () => {
    it('이름에 단계마다 인원과 직전 대비, 분모 10 미만은 n/N', () => {
        render(<Funnel title="가입 퍼널" steps={steps} noun="명" />)

        expect(screen.getByRole('img', {
            name: '가입 퍼널: 가입 12명, 인증 10명(직전 대비 83%), 온보딩 5명(직전 대비 50%), 재방문 1명(직전 대비 1/2)',
        })).toBeInTheDocument()
    })

    it('표에 직전 대비와 첫 단계 대비, 분모를 따로 둔 단계는 사유를 함께', () => {
        render(<Funnel title="가입 퍼널" steps={steps} noun="명" />)

        const table = screen.getByRole('table', { name: '가입 퍼널 단계별 인원' })
        const row = within(table).getByRole('rowheader', { name: '재방문 (가입 7일이 지난 2명 중)' }).closest('tr')
        expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['1명', '1/2', '8%'])
    })

    it('첫 단계가 0이면 한 줄', () => {
        render(<Funnel title="가입 퍼널" steps={steps.map((step) => ({ ...step, value: 0 }))} emptyText="이 기간에 가입한 회원이 없습니다" />)

        expect(screen.getByText('이 기간에 가입한 회원이 없습니다')).toBeInTheDocument()
    })

    it('가장 많이 빠진 단계는 직전 대비 남은 비율이 가장 낮은 단계, 빠진 사람이 없으면 없음', () => {
        expect(biggestDrop(steps)).toMatchObject({ key: 'onboarded', of: 10, value: 5 })
        expect(biggestDrop(steps.map((step) => ({ ...step, value: 3, of: undefined })))).toBeNull()
    })
})
