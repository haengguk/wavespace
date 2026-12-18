import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ListCard from './ListCard'

const LIST = {
    id: 5, title: '라디오헤드 입문 순서', ranked: true, private: false, itemCount: 1200, likeCount: 12345,
    previewImages: ['https://example.test/0/100x100bb.jpg'],
}

describe('ListCard', () => {
    it('메타 줄은 리스트 탐색 줄과 같은 말과 순서, 천 단위를 끊은 숫자', () => {
        renderWithProviders(<ListCard list={LIST} owner={{ username: 'june_notes' }} />)

        expect(screen.getByText('june_notes · 항목 1,200개 · 순위 리스트 · 좋아요 12,345')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /라디오헤드 입문 순서/ })).toHaveAttribute('href', '/lists/5')
    })

    it('담은 것이 없는 비공개 리스트는 이유만 보임', () => {
        renderWithProviders(<ListCard list={{ ...LIST, itemCount: 0, private: true, previewImages: [] }} owner={{ username: 'june_notes' }} />)

        expect(screen.getByText('비공개')).toBeInTheDocument()
        expect(screen.getByText('항목 없음 · 나만 볼 수 있음')).toBeInTheDocument()
    })
})
