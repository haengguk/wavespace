import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Waterfall from './Waterfall'

const steps = (withdrawn) => [
    { key: 'start', label: '기간 초', value: 12, kind: 'total' },
    { key: 'signups', label: '가입', value: 6, kind: 'delta' },
    { key: 'withdrawn', label: '탈퇴', value: -withdrawn, kind: 'delta' },
    { key: 'now', label: '지금', value: 18 - withdrawn, kind: 'total' },
]

describe('Waterfall', () => {
    it('증감은 부호 글자로, 0은 부호 없이', () => {
        render(<Waterfall title="회원 수 변화" steps={steps(0)} noun="명" />)

        expect(screen.getByRole('img', { name: '회원 수 변화: 기간 초 12명, 가입 +6명, 탈퇴 0명, 지금 18명' })).toBeInTheDocument()
    })

    it('줄어든 몫은 빼기 부호(−), 표에는 단계마다 변화와 누적', () => {
        render(<Waterfall title="회원 수 변화" steps={steps(2)} noun="명" />)

        expect(screen.getByRole('img', { name: /탈퇴 −2명, 지금 16명/ })).toBeInTheDocument()
        const table = screen.getByRole('table', { name: '회원 수 변화 단계별 값' })
        const row = within(table).getByRole('rowheader', { name: '탈퇴' }).closest('tr')
        expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['−2명', '16명'])
    })
})
