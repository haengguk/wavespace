import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ConcertFilters from './ConcertFilters'
import { KopisCredit } from './SourceCredit'

const FILTERS = { q: '', status: 'upcoming', foreign: false, period: '', area: '' }

describe('ConcertFilters', () => {
    it('내한·기간·지역 알약은 36px이고 가상 요소를 위아래 4px씩 넓혀 눌림 높이 44px', () => {
        render(<ConcertFilters filters={FILTERS} onChange={vi.fn()} onReset={null} />)

        const chips = [
            screen.getByRole('button', { name: '내한 공연' }),
            screen.getByRole('combobox', { name: '기간 전체' }),
            screen.getByRole('combobox', { name: '지역 전체' }),
        ]
        chips.forEach((chip) => expect(chip).toHaveClass('h-9', 'rounded-full', 'before:-inset-y-1'))
        expect(screen.queryByRole('button', { name: '필터 초기화' })).not.toBeInTheDocument()
    })
})

describe('KopisCredit', () => {
    it('출처 링크는 줄 높이를 그대로 두고 위아래 12px 안쪽 여백으로 눌림 높이 44px', () => {
        render(<KopisCredit />)

        const link = screen.getByRole('link', { name: /공연예술통합전산망/ })
        expect(link).toHaveClass('inline-block', 'py-3', '-my-3')
    })
})
