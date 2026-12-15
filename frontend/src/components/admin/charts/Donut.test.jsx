import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Donut from './Donut'
import { categoryTone } from './vizColors'

const parts = (values) => ['이메일', '구글', '네이버', '카카오'].map((label, index) => ({
    key: label,
    label,
    value: values[index],
    tone: categoryTone(index),
}))

describe('Donut', () => {
    it('이름에 합계와 조각별 값·비율, 가운데 합계', () => {
        const { container } = render(<Donut title="가입 경로" parts={parts([9, 6, 2, 1])} noun="명" />)

        expect(screen.getByRole('img', { name: '가입 경로: 합계 18명, 이메일 9명 50%, 구글 6명 33%, 네이버 2명 11%, 카카오 1명 6%' })).toBeInTheDocument()
        expect(screen.getByText('18')).toBeInTheDocument()
        expect(within(container.querySelector('ul')).getByText('50%')).toBeInTheDocument()
    })

    it('합계가 10 미만이면 범례에 비율 칸을 두지 않고 이름은 n/N', () => {
        const { container } = render(<Donut title="가입 경로" parts={parts([3, 2, 0, 1])} noun="명" />)

        expect(screen.getByRole('img', { name: /이메일 3명 3\/6/ })).toBeInTheDocument()
        expect(within(container.querySelector('ul')).queryByText('3/6')).not.toBeInTheDocument()
        // 0인 조각도 범례와 표에는 남김
        expect(within(container.querySelector('ul')).getByText('네이버')).toBeInTheDocument()
        expect(within(screen.getByRole('table')).getByRole('rowheader', { name: '네이버' })).toBeInTheDocument()
    })

    it('합계가 0이면 한 줄', () => {
        render(<Donut title="가입 경로" parts={parts([0, 0, 0, 0])} noun="명" emptyText="회원이 없습니다" />)

        expect(screen.getByText('회원이 없습니다')).toBeInTheDocument()
    })

    it('5조각 이상은 오류', () => {
        const five = [...parts([1, 1, 1, 1]), { key: 'x', label: 'x', value: 1, tone: categoryTone(4) }]
        expect(() => render(<Donut title="가입 경로" parts={five} />)).toThrow(RangeError)
    })
})
