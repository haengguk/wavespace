import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import TrackRow from './TrackRow'

const rowOf = (title) => screen.getByText(title).closest('.min-h-12')

describe('TrackRow', () => {
    it('올리면 줄은 회색으로 채우고 안쪽 단추의 채움은 한 단계 진하게, 줄의 배치는 그대로', () => {
        renderWithProviders(<TrackRow title="Believer" to="/songs/1" />)

        const row = rowOf('Believer')
        expect(row).toHaveClass('hover:bg-[var(--mb-fill)]', 'hover:[--mb-surface-2:var(--mb-fill-strong)]', 'hover:[--mb-surface-3:var(--mb-fill-deep)]')
        expect(row).toHaveClass('relative', 'px-4', 'py-2')
        expect(row.className).not.toMatch(/-mx-2|rounded|before:/)
    })

    it('지금 보고 있는 곡은 올려도 채우지 않음', () => {
        renderWithProviders(<TrackRow title="Believer" current />)

        expect(rowOf('Believer').className).not.toContain('hover:')
    })
})
