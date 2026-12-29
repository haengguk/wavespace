import { screen, waitFor, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import FeedItem from './FeedItem'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

// 수정 창은 지연 로딩이라 부하 때 첫 조회가 늦지 않도록 미리 받아 둠
beforeAll(() => import('../ui/ReviewDialog'))

const idlePlayer = { current: null, playing: false, play: vi.fn(), toggle: vi.fn(), isCurrent: () => false }

const reviewItem = (review) => ({
    type: 'REVIEW',
    actor: { id: 6, username: 'vinyl_hunter', avatarPath: null },
    review: {
        id: 411,
        targetType: 'SONG',
        rating: 4,
        headline: null,
        comment: '',
        likeCount: 0,
        commentCount: 0,
        liked: false,
        createdAt: '2026-12-02T10:00:00',
        songItunesTrackId: 1097861836,
        songTitle: 'Karma Police',
        songArtist: 'Radiohead',
        ...review,
    },
})

const openMenu = (events) => events.click(screen.getByRole('button', { name: '리뷰 메뉴' }))
const chooseMenu = async (events, name) => {
    await openMenu(events)
    await events.click(screen.getByRole('menuitem', { name }))
}

function renderItem(item, options, props) {
    return renderWithProviders(
        <PlayerContext.Provider value={idlePlayer}>
            <FeedItem item={item} {...props} />
        </PlayerContext.Provider>,
        options,
    )
}

describe('FeedItem', () => {
    it('작성 시각은 일주일 안이면 커뮤니티와 같은 상대 시각, 그 뒤는 날짜. 정확한 시각은 time에 남음', () => {
        const { unmount } = renderItem(reviewItem(), undefined, { now: new Date('2026-12-05T11:00:00').getTime() })
        const recent = screen.getByText('3일 전')
        expect(recent).toHaveAttribute('datetime', '2026-12-02T10:00:00')
        expect(recent).toHaveAttribute('title', '2026.12.02 10:00')
        expect(recent.closest('a')).toHaveAttribute('href', '/reviews/411')
        unmount()

        renderItem(reviewItem(), undefined, { now: new Date('2026-12-09T10:00:00').getTime() })
        expect(screen.getByText('2026.12.02')).toHaveAttribute('datetime', '2026-12-02T10:00:00')
    })

    it('평점만 남긴 평가는 별점 링크 이름 앞에 목적지를 붙임', () => {
        renderItem(reviewItem({ rating: 3.5 }))

        const body = screen.getByRole('link', { name: '리뷰 보기, 5점 만점에 3.5점' })
        expect(body).toHaveAttribute('href', '/reviews/411')
        expect(body.querySelector('p')).toBeNull()
    })

    it('별점은 곡 행에 있고, 그 아래 제목이 리뷰 상세 링크로 본문과 이어짐', () => {
        renderItem(reviewItem({ headline: '다정한 4분', comment: '앨범 안에서 가장 친절한 곡.' }))

        const stars = screen.getByRole('img', { name: '5점 만점에 4점' })
        expect(stars.closest('a')).toBeNull()
        expect(screen.getByText(/· 곡$/).parentElement).toContainElement(stars)

        const link = screen.getByRole('link', { name: '다정한 4분' })
        expect(link).toHaveAttribute('href', '/reviews/411')
        expect(stars.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(link.nextElementSibling).toHaveTextContent('앨범 안에서 가장 친절한 곡.')
    })

    it('긴 본문의 더 보기는 리뷰 상세로 가지 않고 그 자리에서 펼치고 접음', async () => {
        // jsdom은 높이를 재지 못해 다섯 줄을 넘친 것으로 흉내
        vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300)
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(120)
        const { events, getLocation } = renderItem(reviewItem({ comment: '첫 문단\n\n둘째 문단' }))
        const body = () => screen.getByText(/첫 문단/)
        expect(body()).toHaveClass('line-clamp-5')
        expect(body().textContent).toBe('첫 문단\n둘째 문단')

        await events.click(screen.getByRole('button', { name: '더 보기' }))
        expect(getLocation().pathname).toBe('/')
        expect(screen.getByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true')
        expect(body()).not.toHaveClass('line-clamp-5')
        expect(body().textContent).toBe('첫 문단\n\n둘째 문단')
        vi.restoreAllMocks()
    })

    it('다른 사람 리뷰는 더 보기 메뉴에 신고, 본인 리뷰는 수정·삭제를 두고 카드에는 드러내지 않음', async () => {
        const { events, unmount } = renderItem(reviewItem({ rating: 4 }), { user: { id: 99, username: 'other' } })
        expect(screen.queryByText('신고')).toBeNull()
        await openMenu(events)
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['신고'])
        unmount()

        const owner = renderItem(reviewItem({ rating: 4 }), { user: { id: 6, username: 'vinyl_hunter' } })
        await openMenu(owner.events)
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['수정', '삭제'])
    })

    it('관리자가 남의 평가를 숨기면 줄이 사라지고, 내 것에는 숨기기 대신 수정·삭제', async () => {
        api.post.mockResolvedValue({})
        const admin = { id: 1, username: 'wavespace', role: 'ADMIN' }
        const { events, unmount } = renderItem(reviewItem({ rating: 4 }), { user: admin })
        await chooseMenu(events, '숨기기')
        expect(screen.getByRole('dialog', { name: '이 평가를 숨기시겠습니까?' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '숨기기' }))
        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'REVIEW', targetId: 411, note: null })
        await waitFor(() => expect(screen.queryByText('Karma Police')).toBeNull())
        unmount()

        const own = renderItem(reviewItem({ rating: 4 }), { user: { ...admin, id: 6, username: 'vinyl_hunter' } })
        await openMenu(own.events)
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['수정', '삭제'])
    })

    it('로그인 전에는 고를 것이 없어 더 보기 단추를 두지 않음', () => {
        renderItem(reviewItem({ rating: 4 }))

        expect(screen.queryByRole('button', { name: '리뷰 메뉴' })).toBeNull()
    })

    it('메뉴의 신고는 신고 창을, 삭제는 확인을 거쳐 지우고 취소하면 초점이 메뉴 단추로 돌아옴', async () => {
        const other = renderItem(reviewItem({ rating: 4 }), { user: { id: 99, username: 'other' } })
        await chooseMenu(other.events, '신고')
        expect(screen.getByRole('heading', { name: '콘텐츠 신고' })).toBeInTheDocument()
        expect(other.getLocation().pathname).toBe('/')
        other.unmount()

        api.delete.mockResolvedValue({})
        const { events } = renderItem(reviewItem({ rating: 4 }), { user: { id: 6, username: 'vinyl_hunter' } })
        await chooseMenu(events, '삭제')
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('button', { name: '리뷰 메뉴' })).toHaveFocus()

        await chooseMenu(events, '삭제')
        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(api.delete).toHaveBeenCalledWith('/api/reviews/411')
        expect(await screen.findByText('평가를 삭제했습니다.')).toBeInTheDocument()
        expect(screen.queryByRole('article')).toBeNull()
    })

    it('카드 빈 곳은 리뷰 상세로 이동하되, 메뉴가 열려 있을 때의 첫 누름은 메뉴만 닫음', async () => {
        const { events, getLocation } = renderItem(reviewItem({ rating: 4 }), { user: { id: 99, username: 'other' } })
        await openMenu(events)
        await events.click(screen.getByRole('article'))
        expect(getLocation().pathname).toBe('/')
        expect(screen.getByRole('button', { name: '리뷰 메뉴' })).toHaveAttribute('aria-expanded', 'false')

        await events.click(screen.getByRole('article'))
        expect(getLocation().pathname).toBe('/reviews/411')
    })

    it('곡과 앨범의 보조 줄은 같은 순서, 반응은 숫자만 보이고 이름은 온전히 읽힘', () => {
        const { unmount } = renderItem(reviewItem({ likeCount: 3, commentCount: 2 }))
        expect(screen.getByText(/· 곡$/)).toHaveTextContent('Radiohead · 곡')
        expect(screen.getByRole('button', { name: '좋아요 3' })).toHaveTextContent(/^3$/)
        expect(screen.getByRole('link', { name: '댓글 2개 보기' })).toHaveTextContent(/^2$/)
        unmount()

        renderItem(reviewItem({ targetType: 'ALBUM', albumTitle: 'OK Computer', albumArtist: 'Radiohead', itunesCollectionId: 1 }))
        expect(screen.getByText(/· 앨범$/)).toHaveTextContent('Radiohead · 앨범')
    })

    it('링크 복사는 화면을 옮기지 않고 그 리뷰의 주소를 복사', async () => {
        const { events, getLocation } = renderItem(reviewItem({}))
        const writeText = vi.spyOn(navigator.clipboard, 'writeText')

        await events.click(screen.getByRole('button', { name: '링크 복사' }))

        expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/reviews/411`)
        expect(screen.getByText('링크를 복사했습니다')).toBeInTheDocument()
        expect(getLocation().pathname).toBe('/')
    })

    it('대상 행은 상세 링크이고 아티스트 링크와 미리듣기 단추는 따로 눌림', () => {
        const { unmount } = renderItem(reviewItem({}))
        expect(screen.getByRole('link', { name: 'Karma Police' })).toHaveAttribute('href', '/songs/1097861836')
        expect(screen.getByRole('link', { name: 'Radiohead' })).toHaveAttribute('href', '/artists/Radiohead')
        expect(screen.getByRole('button', { name: 'Karma Police 미리듣기' }).closest('a')).toBeNull()
        unmount()

        renderItem(reviewItem({ songItunesTrackId: null, songId: 7 }))
        expect(screen.getByRole('link', { name: 'Karma Police' })).toHaveAttribute('href', '/songs/7')
        expect(screen.queryByRole('button', { name: /미리듣기/ })).toBeNull()
    })

    it('수정 저장 알림은 수정 창이 닫힌 뒤에 띄워 배경막 아래에 깔리지 않음', async () => {
        api.put.mockResolvedValue({})
        const { events } = renderItem(reviewItem({ rating: 4, comment: '다시 들어도 좋습니다.' }), { user: { id: 6, username: 'vinyl_hunter' } })

        await chooseMenu(events, '수정')
        const dialog = await screen.findByRole('dialog')
        await events.click(within(dialog).getByRole('button', { name: '저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/reviews/411', expect.objectContaining({ rating: 4 }))
        // 저장 완료를 잠깐 보여 주는 동안 창은 열려 있고 알림은 아직 없음
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(screen.queryByText('리뷰를 수정했습니다.')).toBeNull()

        expect(await screen.findByText('리뷰를 수정했습니다.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('앨범·아티스트 평가를 고칠 때 본문 안내 문구는 그 대상 종류로', async () => {
        const owner = { user: { id: 6, username: 'vinyl_hunter' } }
        const { events, unmount } = renderItem(reviewItem({ targetType: 'ALBUM', albumTitle: 'OK Computer', albumArtist: 'Radiohead', itunesCollectionId: 1097861387 }), owner)
        await chooseMenu(events, '수정')
        expect(await screen.findByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 앨범에 대한 생각을 남겨 주세요. (선택)')
        unmount()

        const artist = renderItem(reviewItem({ targetType: 'ARTIST', artistName: 'Radiohead' }), owner)
        await chooseMenu(artist.events, '수정')
        expect(await screen.findByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 아티스트에 대한 생각을 남겨 주세요. (선택)')
    })

    it('작성자를 뺀 프로필의 줄에도 본문의 주소 링크와 YouTube 영상이 보임', () => {
        renderItem(reviewItem({ comment: '이 버전으로 https://youtu.be/_TOu_1zVCUk' }), undefined, { showAuthor: false })
        const link = screen.getByRole('link', { name: 'https://youtu.be/_TOu_1zVCUk(새 창)' })
        expect(link).toHaveAttribute('target', '_blank')
        expect(screen.getByRole('button', { name: 'Karma Police 영상 재생' })).toBeInTheDocument()
    })
})
