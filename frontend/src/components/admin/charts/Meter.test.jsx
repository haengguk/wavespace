import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Meter, { MeterList } from './Meter'

describe('Meter', () => {
    it('meter 역할에 이름·범위·값, 기준선 이름과 값을 막대 아래에', () => {
        render(<Meter label="24시간 안 처리율" value={0.75} target={{ value: 0.9, label: '목표' }} />)

        const meter = screen.getByRole('meter', { name: '24시간 안 처리율' })
        expect(meter).toHaveAttribute('aria-valuenow', '0.75')
        expect(meter).toHaveAttribute('aria-valuemax', '1')
        expect(meter).toHaveAttribute('aria-valuetext', '75%')
        expect(screen.getByText('목표 90%')).toBeInTheDocument()
    })

    it('경고 상태는 색만이 아니라 아이콘과 글자로, 읽는 값에도 상태를 붙임', () => {
        const { container } = render(
            <Meter label="setlist.fm 오늘 사용량" value={820} max={1000} valueText="820/1,000회" status="warn" statusText="한도 가까움" />,
        )

        expect(screen.getByText('한도 가까움')).toBeInTheDocument()
        expect(container.querySelector('svg.lucide')).toBeInTheDocument()
        expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', '820/1,000회, 한도 가까움')
    })

    it('한도를 넘은 값은 막대 끝에 두고 실제 값은 글자로', () => {
        render(<Meter label="사용량" value={1200} max={1000} valueText="1,200/1,000회" status="danger" statusText="한도 넘음" />)

        const meter = screen.getByRole('meter')
        expect(meter).toHaveAttribute('aria-valuenow', '1000')
        expect(meter).toHaveAttribute('aria-valuetext', '1,200/1,000회, 한도 넘음')
    })
})

describe('MeterList', () => {
    it('줄마다 미터 하나, 목록 전체 기준선은 한 번만 설명', () => {
        render(
            <MeterList
                items={[
                    { key: 'photo', label: '사진', value: 0.92 },
                    { key: 'mbid', label: 'MBID', value: 0.4, valueText: '4/10', status: 'warn', statusText: '확인 필요' },
                ]}
                target={{ value: 0.8, label: '목표' }}
            />,
        )

        expect(screen.getAllByRole('meter')).toHaveLength(2)
        expect(screen.getByRole('meter', { name: 'MBID' })).toHaveAttribute('aria-valuetext', '4/10, 확인 필요')
        expect(screen.getAllByText('목표 80%')).toHaveLength(1)
    })
})
