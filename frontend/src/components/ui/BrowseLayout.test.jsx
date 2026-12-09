import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import BrowseLayout from './BrowseLayout'

describe('BrowseLayout', () => {
    it('필터가 본문보다 먼저 읽히고 초점을 받음', () => {
        render(
            <BrowseLayout title="리뷰" sideLabel="리뷰 필터" side={<button type="button">최신순</button>}>
                <a href="/reviews/1">첫 리뷰</a>
            </BrowseLayout>,
        )

        const filter = screen.getByRole('button', { name: '최신순' })
        const firstItem = screen.getByRole('link', { name: '첫 리뷰' })
        expect(filter.compareDocumentPosition(firstItem) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getByRole('complementary', { name: '리뷰 필터' })).toContainElement(filter)
    })
})
