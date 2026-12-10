import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ConcertFilters from './ConcertFilters'
import { KopisCredit } from './SourceCredit'

describe('ConcertFilters', () => {
    it('기간 칩은 36px 알약이고 가상 요소를 1px 테두리 안쪽에서 위아래 5px씩 넓혀 눌림 높이 44px', () => {
        render(<ConcertFilters query="" period="all" area="" onChange={vi.fn()} />)

        const chips = within(screen.getByRole('group', { name: '기간' })).getAllByRole('button')
        expect(chips).toHaveLength(3)
        chips.forEach((chip) => {
            expect(chip).toHaveClass('h-9', 'border', 'before:-inset-y-[5px]')
            expect(chip).not.toHaveClass('before:-inset-y-1')
        })
    })
})

describe('KopisCredit', () => {
    it('출처 링크는 줄 높이를 그대로 두고 위아래 12px 안쪽 여백으로 눌림 높이 44px', () => {
        render(<KopisCredit />)

        const link = screen.getByRole('link', { name: /공연예술통합전산망/ })
        expect(link).toHaveClass('inline-block', 'py-3', '-my-3')
    })
})
