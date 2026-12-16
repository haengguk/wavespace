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

    it('커버 색 바탕에서도 고른 칸이 보이도록 디깅 방식·친숙도의 선택 면을 고른 장르 칩과 같은 색으로 채움', () => {
        render(<DigPicker genre="" familiarity="NEW" genres={GENRES} onChange={vi.fn()} />)

        expect(screen.getByRole('radio', { name: '전체' })).toHaveClass('bg-mb-accent', 'text-mb-accent-ink')
        for (const [group, selected] of [['디깅 방식', '직접 고르기'], ['친숙도', '새로운 곡']]) {
            const segment = screen.getByRole('radiogroup', { name: group })
            expect(segment.querySelector('.mb-seg-indicator')).toHaveClass('bg-mb-accent')
            expect(within(segment).getByRole('radio', { name: selected })).toHaveClass('text-mb-accent-ink')
        }
    })
})
