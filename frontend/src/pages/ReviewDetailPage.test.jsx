import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Link, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { IDLE_PROGRESS, PlayerContext } from '../context/playerState'
import RouteFocus from '../components/layout/RouteFocus'
import { renderWithProviders } from '../test/render'
import ReviewDetailPage from './ReviewDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const AUTHOR = { id: 7, username: 'june_notes' }
const REVIEW = {
    id: 5,
    rating: 4,
    headline: null,
    comment: '끝까지 듣게 되는 앨범',
    likeCount: 0,
    liked: false,
    commentCount: 0,
    createdAt: '2026-12-01T10:00:00',
    author: { id: AUTHOR.id, username: AUTHOR.username, avatarPath: null },
    target: {
        type: 'ALBUM',
        itunesId: 1097861387,
        title: 'OK Computer',
        artist: 'Radiohead',
        releaseYear: 1997,
        reviewCount: 3,
        averageRating: 4.2,
    },
}

const renderPage = (user = AUTHOR) => renderWithProviders(<ReviewDetailPage />, {
    route: '/reviews/5',
    path: '/reviews/:reviewId',
    user,
})

const chooseMenu = async (events, name) => {
    await events.click(await screen.findByRole('button', { name: '더 보기' }))
    await events.click(screen.getByRole('menuitem', { name }))
}

describe('ReviewDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/reviews/5' ? REVIEW : { content: [], last: true, totalElements: 0 },
        }))
    })

    it('좁은 화면에서 위에 보이는 대상 카드를 읽는 순서에서도 리뷰보다 앞에 둠', async () => {
        renderPage()

        const heading = await screen.findByRole('heading', { level: 1, name: 'june_notes님의 OK Computer 리뷰' })
        const target = screen.getByRole('region', { name: '리뷰한 앨범' })
        expect(target.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    describe('아티스트 리뷰 머리', () => {
        const photo = { source: 'FANART', url: 'https://assets.fanart.tv/fanart/radiohead-thumb.jpg' }
        const banner = {
            source: 'WIKIMEDIA', fileName: 'Live stage.jpg', focusY: 30, author: '이무대', license: 'CC BY 2.0',
            licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
        }
        const renderArtistReview = (target) => {
            const review = { ...REVIEW, target: { type: 'ARTIST', itunesId: 657515, title: 'Radiohead', averageRating: 4.5, reviewCount: 1, artistImage: photo, artistBanner: null, ...target } }
            api.get.mockImplementation((url) => Promise.resolve({
                data: url === '/api/reviews/5' ? review : { content: [], last: true, totalElements: 0 },
            }))
            return renderPage()
        }

        it('배경 사진이 있으면 머리 전체에 깔고, 배경의 작성자·라이선스를 본문 아래에 표기', async () => {
            const { container } = renderArtistReview({ artistBanner: banner })

            const head = await screen.findByRole('region', { name: '리뷰한 아티스트' })
            expect(head).toHaveClass('mb-under-bar')
            expect(head).toHaveAttribute('data-tone', 'dark')
            expect(head.querySelector('img[srcset]').getAttribute('srcset')).toContain('Live%20stage.jpg?width=1920 1920w')
            expect(container.querySelector('.mb-banner-scrim-compact')).toBeInTheDocument()
            expect(within(head).getByRole('link', { name: 'Radiohead' })).toBeInTheDocument()

            expect(within(head).queryByText(/이무대/)).toBeNull()
            expect(screen.getByRole('link', { name: 'CC BY 2.0' })).toHaveAttribute('href', banner.licenseUrl)
            expect(screen.getByRole('link', { name: 'fanart.tv' })).toBeInTheDocument()
        })

        it('배경 사진을 불러오지 못하면 색 머리로 돌아가고 그 출처도 뺌', async () => {
            renderArtistReview({ artistBanner: banner })
            const head = await screen.findByRole('region', { name: '리뷰한 아티스트' })

            fireEvent.error(head.querySelector('img[srcset]'))

            expect(head.querySelector('img[srcset]')).toBeNull()
            expect(head).not.toHaveClass('mb-under-bar')
            expect(screen.queryByRole('link', { name: 'CC BY 2.0' })).toBeNull()
        })

        it('배경이 없는 아티스트와 앨범 리뷰는 색 머리 그대로', async () => {
            const { unmount } = renderArtistReview({})
            expect(await screen.findByRole('region', { name: '리뷰한 아티스트' })).not.toHaveClass('mb-under-bar')
            unmount()

            api.get.mockImplementation((url) => Promise.resolve({
                data: url === '/api/reviews/5' ? REVIEW : { content: [], last: true, totalElements: 0 },
            }))
            renderPage()
            expect(await screen.findByRole('region', { name: '리뷰한 앨범' })).not.toHaveClass('mb-under-bar')
            expect(screen.queryByRole('link', { name: 'fanart.tv' })).toBeNull()
        })
    })

    it('리뷰한 앨범을 머리에서 바로 미리 들음', async () => {
        const play = vi.fn()
        const player = {
            current: null, playing: false, error: '', play, toggle: vi.fn(), seek: vi.fn(), close: vi.fn(), stopHidden: vi.fn(),
            isCurrent: () => false, subscribeProgress: () => () => {}, getProgress: () => IDLE_PROGRESS,
        }
        // 조회 결과가 대상별로 남으므로 다른 테스트와 겹치지 않는 앨범 사용
        const album = { ...REVIEW, target: { ...REVIEW.target, itunesId: 77 } }
        api.get.mockImplementation((url) => Promise.resolve(url.startsWith('/api/music/previews/')
            ? { status: 200, data: { itunesTrackId: 9, title: 'Airbag', artist: 'Radiohead', imageUrl: null, previewUrl: 'https://p/9.m4a' } }
            : { data: url === '/api/reviews/5' ? album : { content: [], last: true, totalElements: 0 } }))
        const { events } = renderWithProviders(
            <PlayerContext.Provider value={player}><ReviewDetailPage /></PlayerContext.Provider>,
            { route: '/reviews/5', path: '/reviews/:reviewId', user: AUTHOR },
        )

        await events.click(await screen.findByRole('button', { name: 'OK Computer 미리듣기' }))
        await waitFor(() => expect(play).toHaveBeenCalled())
        expect(play.mock.calls[0][0][0]).toMatchObject({ id: '9', title: 'Airbag' })
        expect(api.get).toHaveBeenCalledWith('/api/music/previews/albums/77')
    })

    it('내 리뷰의 더 보기에서 삭제를 확인한 뒤 지우고, 취소하면 초점이 메뉴 단추로 돌아옴', async () => {
        api.delete.mockResolvedValue({})
        const { events, getLocation } = renderPage()

        await chooseMenu(events, '삭제')
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('button', { name: '더 보기' })).toHaveFocus()

        await chooseMenu(events, '삭제')
        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(api.delete).toHaveBeenCalledWith('/api/reviews/5')
        await waitFor(() => expect(getLocation().pathname).toBe('/albums/1097861387'))
    })

    it('주소로 바로 들어와 댓글로 내려간 뒤에도 뒤로는 앱 밖이 아니라 리뷰한 대상으로 감', async () => {
        // 로그인 전에는 초점을 보낼 입력칸이 없어 댓글 자리로 이동
        const { events, getLocation } = renderPage(null)

        await events.click(await screen.findByRole('link', { name: '댓글 0개 보기' }))
        expect(getLocation().hash).toBe('#comments')
        await events.click(screen.getByRole('button', { name: 'OK Computer' }))
        expect(getLocation().pathname).toBe('/albums/1097861387')
    })

    it('바로 들어온 리뷰를 지우면 돌아갈 기록이 없다는 사실을 대상 화면에 넘기고, 앱 안에서 들어왔으면 넘기지 않음', async () => {
        api.delete.mockResolvedValue({})
        const remove = async (events) => {
            await chooseMenu(events, '삭제')
            await events.click(screen.getByRole('button', { name: '삭제' }))
        }
        const direct = renderPage()
        await remove(direct.events)
        await waitFor(() => expect(direct.getLocation().pathname).toBe('/albums/1097861387'))
        expect(direct.getLocation().state).toEqual({ direct: true })
        direct.unmount()

        const inApp = renderWithProviders(
            <Routes>
                <Route path="/" element={<Link to="/reviews/5">리뷰로 이동</Link>} />
                <Route path="/reviews/:reviewId" element={<ReviewDetailPage />} />
            </Routes>,
            { user: AUTHOR },
        )
        await inApp.events.click(screen.getByRole('link', { name: '리뷰로 이동' }))
        await remove(inApp.events)
        await waitFor(() => expect(inApp.getLocation().pathname).toBe('/albums/1097861387'))
        expect(inApp.getLocation().state).toBeNull()
    })

    it('남의 리뷰는 더 보기에 신고만 두고, 로그인 전에는 더 보기가 없음', async () => {
        const { events, unmount } = renderWithProviders(<ReviewDetailPage />, { route: '/reviews/5', path: '/reviews/:reviewId', user: { id: 99, username: 'other' } })
        await events.click(await screen.findByRole('button', { name: '더 보기' }))
        expect(screen.getAllByRole('menuitem')).toHaveLength(1)
        await events.click(screen.getByRole('menuitem', { name: '신고' }))
        expect(screen.getByRole('heading', { name: '콘텐츠 신고' })).toBeInTheDocument()
        unmount()

        renderWithProviders(<ReviewDetailPage />, { route: '/reviews/5', path: '/reviews/:reviewId', user: null })
        expect(await screen.findByRole('heading', { level: 1, name: 'june_notes님의 OK Computer 리뷰' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    })

    it('관리자가 남의 리뷰를 숨기면 리뷰한 대상으로 나감', async () => {
        api.post.mockResolvedValue({})
        const { events, getLocation } = renderPage({ id: 99, username: 'wavespace', role: 'ADMIN' })

        await chooseMenu(events, '숨기기')
        expect(api.post).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/admin/content/hide', { targetType: 'REVIEW', targetId: 5, note: null })
        await waitFor(() => expect(getLocation().pathname).toBe('/albums/1097861387'))
    })

    it('제목이 있으면 그 제목이 h1이고 별점 → 제목 → 작성자 → 본문 순서', async () => {
        const review = { ...REVIEW, headline: '늦은 밤의 앨범' }
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/reviews/5' ? review : { content: [], last: true, totalElements: 0 },
        }))
        renderPage()

        const heading = await screen.findByRole('heading', { level: 1, name: '늦은 밤의 앨범' })
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
        const article = within(screen.getByRole('article'))
        const order = [article.getByRole('img', { name: '5점 만점에 4점' }), heading, article.getByRole('link', { name: 'june_notes' }), article.getByText('끝까지 듣게 되는 앨범')]
        order.slice(1).forEach((node, index) => {
            expect(order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        })
    })

    it('본문의 주소는 링크로, 첫 YouTube 영상은 본문과 반응 사이에 보임. 영상이 없으면 자리도 없음', async () => {
        const answer = (comment) => api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/reviews/5' ? { ...REVIEW, comment } : { content: [], last: true, totalElements: 0 },
        }))
        answer('이 버전으로 들어야 함\nhttps://youtu.be/_TOu_1zVCUk?t=90')
        const { unmount } = renderPage()

        const link = await screen.findByRole('link', { name: 'https://youtu.be/_TOu_1zVCUk?t=90(새 창)' })
        const video = screen.getByRole('button', { name: 'OK Computer 영상 재생' })
        const like = screen.getByRole('button', { name: /^좋아요/ })
        expect(link.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(video.compareDocumentPosition(like) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        unmount()

        answer('https://example.com 참고')
        renderPage()
        expect(await screen.findByRole('link', { name: 'https://example.com(새 창)' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /영상 재생/ })).toBeNull()
    })

    describe('작성자 팔로우', () => {
        const other = { id: 99, username: 'other' }
        const renderAs = (user, author = {}) => {
            const review = { ...REVIEW, author: { ...REVIEW.author, followedByMe: false, ...author } }
            api.get.mockImplementation((url) => Promise.resolve({
                data: url === '/api/reviews/5' ? review : { content: [], last: true, totalElements: 0 },
            }))
            return renderWithProviders(<ReviewDetailPage />, { route: '/reviews/5', path: '/reviews/:reviewId', user })
        }

        it('팔로우를 누르면 바로 팔로잉으로 바뀌고, 이미 팔로우한 작성자는 팔로잉으로 시작', async () => {
            api.put.mockResolvedValue({})
            const { events, unmount } = renderAs(other)
            await events.click(await screen.findByRole('button', { name: '팔로우, june_notes' }))
            expect(api.put).toHaveBeenCalledWith('/api/users/7/follow')
            expect(screen.getByRole('button', { name: '팔로잉, june_notes' })).toBeInTheDocument()
            unmount()

            renderAs(other, { followedByMe: true })
            expect(await screen.findByRole('button', { name: '팔로잉, june_notes' })).toBeInTheDocument()
        })

        it('비로그인은 로그인 화면으로 보내고, 내 리뷰와 탈퇴한 작성자에는 단추가 없음', async () => {
            const guest = renderAs(null)
            await guest.events.click(await screen.findByRole('button', { name: '팔로우, june_notes' }))
            expect(guest.getLocation().pathname).toBe('/login')
            guest.unmount()

            const mine = renderAs(AUTHOR)
            await screen.findByRole('article')
            expect(screen.queryByRole('button', { name: /팔로우/ })).toBeNull()
            mine.unmount()

            renderAs(other, { username: '탈퇴한 사용자' })
            await screen.findByRole('article')
            expect(screen.queryByRole('button', { name: /팔로우/ })).toBeNull()
        })
    })

    it('좋아요와 댓글 수는 반응 줄 위 한 줄에만 보이고 단추는 글자만', async () => {
        renderPage()

        expect(await screen.findByText('좋아요 0 · 댓글 0')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '댓글 0개 보기' })).toHaveTextContent(/^댓글$/)
        expect(screen.getByRole('button', { name: '좋아요 0' })).toHaveTextContent(/^좋아요$/)
    })

    it("반응 줄의 '댓글'을 누르면 바로 아래 입력칸으로 초점", async () => {
        const { events, getLocation } = renderPage()

        await events.click(await screen.findByRole('link', { name: '댓글 0개 보기' }))

        expect(screen.getByRole('textbox', { name: '댓글' })).toHaveFocus()
        expect(getLocation().hash).toBe('')
    })

    it('댓글 안내는 남의 리뷰에만 작성자 이름을 넣음', async () => {
        const { unmount } = renderPage()
        expect(await screen.findByPlaceholderText('댓글을 입력해 주세요')).toBeInTheDocument()
        unmount()

        renderPage({ id: 99, username: 'someone' })
        expect(await screen.findByPlaceholderText(`${AUTHOR.username}님에게 댓글 남기기`)).toBeInTheDocument()
    })

    it('비로그인이 좋아요를 누르면 리뷰한 대상과 이유를 들고 로그인 화면으로 감', async () => {
        const { events, getLocation } = renderWithProviders(<ReviewDetailPage />, { route: '/reviews/5', path: '/reviews/:reviewId' })

        await events.click(await screen.findByRole('button', { name: '좋아요 0' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from.pathname).toBe('/reviews/5')
        expect(getLocation().state.prompt).toMatchObject({ title: 'OK Computer', message: '로그인하면 이 리뷰에 좋아요를 남길 수 있습니다.' })
        expect(api.post).not.toHaveBeenCalled()
    })

    it('앨범 리뷰를 고칠 때 본문 안내 문구는 앨범 기준', async () => {
        const { events } = renderPage()

        await chooseMenu(events, '수정')

        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 앨범에 대한 생각을 남겨 주세요. (선택)')
    })

    it('별점만 남긴 평가는 제목을 평가로 두고, 작성자에게만 그 자리에서 리뷰 쓰기를 보임', async () => {
        const rated = { ...REVIEW, comment: '', headline: null }
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/reviews/5' ? rated : { content: [], last: true, totalElements: 0 },
        }))
        const { events, unmount } = renderPage()

        expect(await screen.findByRole('heading', { level: 1, name: 'june_notes님의 OK Computer 평가' })).toBeInTheDocument()
        expect(screen.getByRole('region', { name: '평가한 앨범' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /앨범 보기/ })).toHaveAttribute('href', '/albums/1097861387')
        expect(screen.getByText('4점')).toBeInTheDocument()
        expect(screen.getByText('별점만 남긴 평가입니다. 감상을 더하면 리뷰로 쌓입니다.')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '리뷰 쓰기' }))
        expect(screen.getByRole('dialog', { name: '평가 수정' })).toBeInTheDocument()
        unmount()

        renderWithProviders(<ReviewDetailPage />, { route: '/reviews/5', path: '/reviews/:reviewId', user: { id: 99, username: 'other' } })
        expect(await screen.findByText('별점만 남긴 평가입니다.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '리뷰 쓰기' })).not.toBeInTheDocument()
    })
})

describe('ReviewDetailPage 오류·없음 상태', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    // 첫 화면에서 링크로 리뷰 상세에 들어가 경로 이동 초점 처리를 거침
    const renderFromLink = () => renderWithProviders(
        <>
            <RouteFocus />
            <main id="main">
                <Routes>
                    <Route path="/" element={<Link to="/reviews/5">리뷰로 이동</Link>} />
                    <Route path="/reviews/:reviewId" element={<ReviewDetailPage />} />
                </Routes>
            </main>
        </>,
    )

    it('불러오기 실패는 h1 오류 제목으로 초점을 옮기고 alert로 알리며, 다시 시도로 리뷰를 보임', async () => {
        let fail = true
        api.get.mockImplementation((url) => {
            if (fail) return Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
            return Promise.resolve({ data: url === '/api/reviews/5' ? REVIEW : { content: [], last: true, totalElements: 0 } })
        })
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '리뷰로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '리뷰를 불러오지 못했습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).not.toBeNull()
        // 상태 제목 외에 숨은 h1을 따로 두지 않음
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

        fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('heading', { level: 1, name: 'june_notes님의 OK Computer 리뷰' })).toBeInTheDocument()
    })

    it('없는 리뷰(404)는 h1 안내 제목으로 초점을 옮기고 alert는 쓰지 않음', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '리뷰로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '리뷰를 찾을 수 없습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).toBeNull()
    })
})
