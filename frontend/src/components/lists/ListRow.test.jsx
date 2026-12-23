import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ListRow, { ListRowsSkeleton } from './ListRow'

const LIST = {
    id: 5, title: '라디오헤드 입문 순서', description: null, ranked: false, private: false, itemCount: 5, likeCount: 1, commentCount: 0,
    previewImages: [], owner: { id: 2, username: 'june_notes', avatarPath: null },
}
const covers = (count) => Array.from({ length: count }, (_, index) => `https://example.test/${index}/100x100bb.jpg`)
const columns = (element) => [...element.classList].filter((name) => name.startsWith('md:grid-cols-'))

describe('ListRow', () => {
    // jsdom은 배치를 계산하지 않아 칸 정의로 확인. 커버 칸이 auto면 커버 수만큼 좁아져 줄마다 제목 자리가 달라짐
    it('커버 칸은 커버 수와 상관없이 같은 폭이고 뼈대도 같은 칸을 씀', () => {
        renderWithProviders(
            <ul>{[0, 1, 2, 3, 4, 5].map((count) => <ListRow key={count} list={{ ...LIST, id: count, previewImages: covers(count) }} />)}</ul>,
        )
        for (const row of screen.getAllByRole('listitem')) expect(columns(row)).toEqual(['md:grid-cols-[132px_minmax(0,1fr)_auto]'])

        const { container } = renderWithProviders(<ListRowsSkeleton count={1} />)
        expect(columns(container.querySelector('[aria-busy="true"]').firstElementChild)).toEqual(['md:grid-cols-[132px_minmax(0,1fr)_auto]'])
    })

    it('설명은 적은 줄바꿈을 살리고, 연달아 있는 빈 줄은 줄바꿈 하나로 합쳐 두 줄까지 보임', () => {
        renderWithProviders(<ul><ListRow list={{ ...LIST, description: '첫 줄\n둘째 줄\n\n \n넷째 줄' }} /></ul>)

        const description = screen.getByText(/^첫 줄/)
        expect(description.textContent).toBe('첫 줄\n둘째 줄\n넷째 줄')
        expect(description).toHaveClass('whitespace-pre-line', 'line-clamp-2')
    })
})
