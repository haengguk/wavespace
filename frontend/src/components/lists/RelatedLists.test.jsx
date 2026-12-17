import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import RelatedLists from './RelatedLists'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const list = (id) => ({
    id, title: `리스트 ${id}`, description: '', itemCount: 3, likeCount: 0, commentCount: 0, previewImages: [], owner: { id: 1, username: 'june' },
})

describe('RelatedLists', () => {
    beforeEach(() => api.get.mockReset())

    it('담긴 리스트 세 개는 1024px부터 한 줄에 셋', async () => {
        api.get.mockResolvedValue({ data: [list(1), list(2), list(3)] })
        renderWithProviders(<RelatedLists url="/api/lists/by-item" heading="이 곡이 담긴 리스트" />)

        const grid = (await screen.findByText('리스트 1')).closest('ul')
        expect(grid).toHaveClass('sm:grid-cols-2', 'lg:grid-cols-3')
        expect(grid.className).not.toContain('xl:')
    })
})
