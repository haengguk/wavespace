import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ReviewCard from './ReviewCard'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const songReview = (id) => ({
    id,
    targetType: 'SONG',
    userId: 3,
    username: 'writer',
    rating: 4,
    headline: '좋은 곡',
    comment: '여러 번 들었다',
    likeCount: 0,
    commentCount: 0,
})

const renderCards = (reviews, { options, ...props } = {}) => renderWithProviders(
    reviews.map((review) => <ReviewCard key={review.id} review={review} {...props} />),
    options,
)

describe('ReviewCard', () => {
    it('작성한 지 일주일이 안 되면 상대 시각, 그 뒤는 날짜로 보이고 정확한 시각을 함께 둠', () => {
        const recent = new Date(Date.now() - 3 * 86_400_000 - 60_000).toISOString()
        renderCards([{ ...songReview(1), createdAt: recent }, { ...songReview(2), createdAt: '2026-01-05T12:00:00' }])

        expect(screen.getByText('3일 전')).toHaveAttribute('dateTime', recent)
        expect(screen.getByText('2026.01.05')).toHaveAttribute('dateTime', '2026-01-05T12:00:00')
    })

    it('카드 빈 곳을 누르면 리뷰 상세로, 안쪽 링크는 각자의 주소로 이동', async () => {
        const { events, getLocation } = renderCards([songReview(10)])

        await events.click(screen.getByText('여러 번 들었다'))
        expect(getLocation().pathname).toBe('/reviews/10')

        await events.click(screen.getByRole('link', { name: 'writer' }))
        expect(getLocation().pathname).toBe('/users/3')
    })

    it('제목이 있으면 제목이, 없으면 별점이 리뷰 상세 링크이고 별점 링크는 이름에 목적지를 앞세움', async () => {
        const { events, getLocation } = renderCards([songReview(21), { ...songReview(22), headline: '', rating: 3.5 }])

        const [titled, untitled] = screen.getAllByRole('article')
        expect(within(titled).getByRole('img', { name: '5점 만점에 4점' }).closest('a')).toBeNull()
        expect(within(untitled).getByRole('link', { name: '리뷰 보기, 5점 만점에 3.5점' })).toHaveAttribute('href', '/reviews/22')

        const title = within(titled).getByRole('link', { name: '좋은 곡' })
        expect(title).toHaveAttribute('href', '/reviews/21')
        title.focus()
        await events.keyboard('{Enter}')
        expect(getLocation().pathname).toBe('/reviews/21')
    })

    it('별점 → 제목 → 본문 → 작성자 순서이고, 본문 칸이 남는 높이를 채워 작성자 줄이 바닥에 붙음', () => {
        renderCards([songReview(23)])

        const order = [
            screen.getByRole('img', { name: '5점 만점에 4점' }),
            screen.getByRole('link', { name: '좋은 곡' }),
            screen.getByText('여러 번 들었다'),
            screen.getByRole('link', { name: 'writer' }),
        ]
        order.slice(1).forEach((node, index) => {
            expect(order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        })
        expect(screen.getByRole('article')).toHaveClass('flex', 'flex-col', 'min-w-0')
        expect(screen.getByText('여러 번 들었다').parentElement).toHaveClass('flex-1')
    })

    it('긴 이름은 말줄임되고 내 리뷰 표시와 반응은 줄어들지 않음. 반응은 숫자만 보이고 이름은 온전히 읽힘', () => {
        const name = '가나다라마바사아자차카타파하가나다라마바'
        renderCards([{ ...songReview(24), username: name, likeCount: 12, commentCount: 3 }], { mine: true })

        expect(screen.getByRole('link', { name }).parentElement).toHaveClass('min-w-0', 'truncate')
        expect(screen.getByText('내 리뷰')).toHaveClass('shrink-0')
        const like = screen.getByRole('button', { name: '좋아요 12' })
        expect(like).toHaveTextContent(/^12$/)
        expect(like.parentElement).toHaveClass('shrink-0')
        expect(screen.getByRole('link', { name: '댓글 3개' })).toHaveTextContent(/^3$/)
        expect(screen.getByRole('link', { name: '댓글 3개' })).toHaveAttribute('href', '/reviews/24#comments')
    })

    it('남의 리뷰 메뉴는 신고 창을 열고, 로그인 전에는 메뉴가 없음', async () => {
        const { events, unmount, getLocation } = renderCards([songReview(25)], { options: { user: { id: 99, username: 'other' } } })
        await events.click(screen.getByRole('button', { name: '리뷰 메뉴' }))
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['신고'])
        await events.click(screen.getByRole('menuitem', { name: '신고' }))
        expect(screen.getByRole('heading', { name: '콘텐츠 신고' })).toBeInTheDocument()
        expect(getLocation().pathname).toBe('/')
        unmount()

        renderCards([songReview(25)])
        expect(screen.queryByRole('button', { name: '리뷰 메뉴' })).toBeNull()
    })

    it('내 리뷰 메뉴의 삭제는 확인을 거치고, 취소하면 초점이 메뉴 단추로 돌아옴', async () => {
        const onEdit = vi.fn()
        const onDelete = vi.fn()
        const { events } = renderCards([songReview(26)], { isOwner: true, onEdit, onDelete, options: { user: { id: 3, username: 'writer' } } })
        const choose = async (name) => {
            await events.click(screen.getByRole('button', { name: '리뷰 메뉴' }))
            await events.click(screen.getByRole('menuitem', { name }))
        }

        await choose('수정')
        expect(onEdit).toHaveBeenCalledTimes(1)

        await choose('삭제')
        expect(onDelete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('button', { name: '리뷰 메뉴' })).toHaveFocus()

        await choose('삭제')
        await events.click(within(screen.getByRole('group', { name: '리뷰를 삭제하시겠습니까?' })).getByRole('button', { name: '삭제' }))
        expect(onDelete).toHaveBeenCalledTimes(1)
    })

    it('별점 옆에 숫자를 병기하되 읽는 문구는 별의 이름 하나로만 남기고, 빈 별 외곽선은 3:1 필드 보더 색', () => {
        renderCards([{ ...songReview(13), rating: 3.5 }])

        const stars = screen.getByRole('img', { name: '5점 만점에 3.5점' })
        const number = stars.nextElementSibling
        expect(number).toHaveTextContent('3.5')
        expect(number).toHaveAttribute('aria-hidden', 'true')
        // 꽉 찬 별 3개·반 별 1개·빈 별 1개 모두 밑에 깔린 빈 별 모양이 외곽선 색을 가짐
        const emptyLayers = stars.querySelectorAll('svg:first-child')
        expect(emptyLayers).toHaveLength(5)
        emptyLayers.forEach((svg) => expect(svg).toHaveClass('text-mb-input-border'))
    })

    it('작성자 프로필은 이름 링크 하나로만 거치고 옆 아바타 링크는 탭 순서와 보조기기에서 빠짐', () => {
        const { container } = renderCards([songReview(10)])

        const profileLinks = [...container.querySelectorAll('a[href="/users/3"]')]
        expect(profileLinks).toHaveLength(2)
        expect(screen.getAllByRole('link', { name: 'writer' })).toHaveLength(1)
        const avatarLink = profileLinks.find((link) => !link.textContent.trim())
        expect(avatarLink).toHaveAttribute('tabindex', '-1')
        expect(avatarLink).toHaveAttribute('aria-hidden', 'true')
    })

    it('본문의 주소는 새 창 링크이고, 눌러도 카드가 리뷰 상세로 가지 않음', async () => {
        const { events, getLocation } = renderCards([{ ...songReview(10), comment: '이 버전으로 https://youtu.be/_TOu_1zVCUk' }])
        const link = screen.getByRole('link', { name: 'https://youtu.be/_TOu_1zVCUk(새 창)' })
        expect(link).toHaveAttribute('target', '_blank')

        await events.click(link)
        expect(getLocation().pathname).toBe('/')
        expect(screen.queryByRole('button', { name: /영상 재생/ })).toBeNull()
    })
})
