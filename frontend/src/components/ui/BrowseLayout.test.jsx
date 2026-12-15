import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import BrowseLayout from './BrowseLayout'

describe('BrowseLayout', () => {
    it('필터가 본문보다 먼저 읽히고 초점을 받음', () => {
        render(
            <BrowseLayout title="리뷰" filterLabel="리뷰 필터" filters={<button type="button">최신순</button>}>
                <a href="/reviews/1">첫 리뷰</a>
            </BrowseLayout>,
        )

        const filter = screen.getByRole('button', { name: '최신순' })
        const firstItem = screen.getByRole('link', { name: '첫 리뷰' })
        expect(filter.compareDocumentPosition(firstItem) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getByRole('group', { name: '리뷰 필터' })).toContainElement(filter)
    })

    it('곁들이 칸은 목록 뒤에 오고, 없으면 칸을 만들지 않음', () => {
        const { rerender } = render(<BrowseLayout title="커뮤니티" aside={<a href="/members">회원</a>} asideLabel="둘러보기"><a href="/board/1">첫 글</a></BrowseLayout>)
        const list = screen.getByRole('link', { name: '첫 글' })
        expect(list.compareDocumentPosition(screen.getByRole('link', { name: '회원' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getByRole('complementary', { name: '둘러보기' })).toBeInTheDocument()

        rerender(<BrowseLayout title="리뷰"><a href="/reviews/1">첫 리뷰</a></BrowseLayout>)
        expect(screen.queryByRole('complementary')).toBeNull()
    })
})
