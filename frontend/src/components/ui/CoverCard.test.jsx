import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CoverCard from './CoverCard'

const renderCard = (props) => render(
    <MemoryRouter><CoverCard to="/albums/1" title="한 줄 제목" {...props} /></MemoryRouter>,
)

describe('CoverCard', () => {
    it.each([
        ['발매 연도·종류', { meta: '앨범 · 2024' }, '앨범 · 2024'],
        ['별점과 리뷰 수', { averageRating: 4, reviewCount: 12 }, '리뷰'],
        ['덧붙인 줄', { footer: <p>담은 날</p> }, '담은 날'],
    ])('%s: 제목 줄 수가 달라도 카드 맨 아래에 붙음', (_, props, text) => {
        const { container } = renderCard(props)
        expect(container.firstElementChild).toHaveClass('flex', 'h-full', 'flex-col')
        const bottom = screen.getByText(text, { exact: false }).closest('.mt-auto')
        expect(bottom).not.toBeNull()
        expect(bottom).toBe(container.firstElementChild.lastElementChild)
    })

    it('띄어쓰기 없는 긴 제목도 카드 폭 안에서 끊음', () => {
        renderCard({ title: 'A'.repeat(80) })
        expect(screen.getByText('A'.repeat(80)).closest('[class*="line-clamp-2"]').className).toContain('[overflow-wrap:anywhere]')
    })
})
