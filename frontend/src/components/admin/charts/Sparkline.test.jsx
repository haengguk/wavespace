import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Sparkline from './Sparkline'

const slots = (container) => Array.from(container.querySelectorAll('span.flex-1'))

describe('Sparkline', () => {
    it('막대형은 값마다 칸 하나, 기록 전 칸은 비우고 마지막 값만 강조', () => {
        const { container } = render(<Sparkline values={[1, 0, null, 3]} />)

        const cells = slots(container)
        expect(cells).toHaveLength(4)
        expect(cells[2]).toBeEmptyDOMElement()
        expect(cells[3]).toHaveAttribute('data-current', 'true')
        expect(container.querySelectorAll('[data-current]')).toHaveLength(1)
    })

    it('뒤쪽이 기록 전이면 마지막으로 기록된 칸을 강조', () => {
        const { container } = render(<Sparkline values={[1, 2, null]} />)

        expect(slots(container)[1]).toHaveAttribute('data-current', 'true')
    })

    it('이름이 있으면 그림 하나로 읽히고 없으면 장식으로 숨김', () => {
        const { container, rerender } = render(<Sparkline values={[1, 2]} label="최근 30일 가입 흐름" />)
        expect(screen.getByRole('img', { name: '최근 30일 가입 흐름' })).toBeInTheDocument()

        rerender(<Sparkline values={[1, 2]} />)
        expect(screen.queryByRole('img')).not.toBeInTheDocument()
        expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
    })

    it('모두 기록 전이면 그리지 않음', () => {
        const { container } = render(<Sparkline values={[null, null]} />)

        expect(container).toBeEmptyDOMElement()
    })

    it('선형은 기록 전 칸에서 선을 끊고 끝점 하나만', () => {
        const { container } = render(<Sparkline values={[1, null, 2, 3]} variant="line" />)

        const path = container.querySelector('path').getAttribute('d')
        expect(path.match(/M/g)).toHaveLength(2)
        expect(container.querySelectorAll('[data-current]')).toHaveLength(1)
    })
})
