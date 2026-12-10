import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import DigPicker from './DigPicker'

const GENRES = { state: 'ready', data: [{ code: 'kpop', label: 'K-팝' }, { code: 'rock', label: '록' }], retry: vi.fn() }

describe('DigPicker', () => {
    it('장르 칩은 테두리 없는 36px 알약이고 가상 요소를 위아래 4px씩 넓혀 눌림 높이 44px', () => {
        render(<DigPicker genre="" familiarity="NEW" genres={GENRES} onChange={vi.fn()} />)

        const chips = within(screen.getByRole('radiogroup', { name: '장르' })).getAllByRole('radio')
        expect(chips.map((chip) => chip.textContent)).toEqual(['전체', 'K-팝', '록'])
        chips.forEach((chip) => {
            expect(chip).toHaveClass('h-9', 'rounded-full', 'before:-inset-y-1')
            expect(chip).not.toHaveClass('border')
        })
    })
})
