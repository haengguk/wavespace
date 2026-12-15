import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Gauge from './Gauge'

const meter = () => screen.getByRole('meter', { name: '오늘 호출' })

describe('Gauge', () => {
    it('한도의 80% 전에는 상태 글자 없이 값과 비율만 읽힌다', () => {
        render(<Gauge label="오늘 호출" value={312} max={1000} unit="회" />)

        expect(meter()).toHaveAttribute('aria-valuetext', '312회, 한도 1,000회의 31%')
        expect(meter()).toHaveAttribute('aria-valuenow', '312')
        expect(screen.getByText('한도의 31%')).toBeInTheDocument()
        expect(screen.queryByText('한도에 가까움')).not.toBeInTheDocument()
    })

    it('80%부터 경고, 한도에 닿으면 위험 글자를 함께 보인다', () => {
        const { rerender } = render(<Gauge label="오늘 호출" value={800} max={1000} unit="회" />)
        expect(screen.getByText('한도에 가까움')).toBeInTheDocument()

        rerender(<Gauge label="오늘 호출" value={1000} max={1000} unit="회" dangerText="한도 도달" />)
        expect(screen.getByText('한도 도달')).toHaveClass('text-mb-danger')
        expect(meter()).toHaveAttribute('aria-valuetext', '1,000회, 한도 1,000회의 100%, 한도 도달')
    })

    it('0이면 채움 호를 그리지 않는다', () => {
        const { container } = render(<Gauge label="오늘 호출" value={0} max={1000} />)

        expect(container.querySelectorAll('path')).toHaveLength(1)
    })
})
