import { act, screen, waitFor, within } from '@testing-library/react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import ScrollManager from '../components/layout/ScrollManager'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { BELOW_LG } from '../hooks/useMediaQuery'
import { setMediaMatches } from '../test/browserMocks'
import { mockPageScroll } from '../test/pageScroll'
import { renderWithProviders } from '../test/render'
import { clearScrollPositions } from '../utils/scrollPositions'
import ArtistPage from './ArtistPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn(), post: vi.fn() } }))

const PREVIEW = { itunesTrackId: 501, title: '대표곡', artist: '가수', imageUrl: null, previewUrl: 'https://example.test/p.m4a' }
const distribution = [{ rating: 4, count: 2 }]
const BANNER = {
    source: 'WIKIMEDIA', fileName: 'Live stage.jpg', focusY: 30, author: '이무대', license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
}

const songsResponse = (songs) => ({ data: { itunesArtistId: 123, artistName: 'Gasu', songs, partial: false } })

// 주소별 가짜 응답. 끝부분(아티스트 API) 또는 앞부분(미리듣기 API)으로 찾음
function mockApi(overrides = {}) {
    const routes = {
        '/123/songs': songsResponse([]),
        '/top-tracks': { data: [] },
        '/albums': { data: [{ collectionId: 9, collectionName: '첫 앨범', releaseDate: '2015-03-01' }] },
        '/profile': { data: { itunesArtistId: 123, imageStatus: 'NONE' } },
        '/concerts': { data: [] },
        '/ratings': { data: { reviewCount: 2, averageRating: 4, distribution, myReview: null } },
        '/reviews': { data: { content: [], last: true } },
        '/raters/rating-only': { data: { lead: null, totalCount: 0, withdrawnCount: 0, content: [], page: 0, size: 10, last: true } },
        '/status': { data: { listenLater: false } },
        '/api/users/me/lists': { data: [] },
        '/lists': { data: [] },
        '/api/music/previews/artists': { status: 200, data: PREVIEW },
        '/similar': { data: { status: 'NONE', items: [] } },
        ...overrides,
    }
    api.get.mockImplementation((url) => {
        const path = url.split('?')[0]
        const key = Object.keys(routes).find((suffix) => path.endsWith(suffix) || path.startsWith(suffix))
        if (!key) return Promise.reject(new Error(`unexpected ${url}`))
        return Promise.resolve(routes[key])
    })
}

// 미리듣기 조회 결과가 모듈 안에 캐시되므로 테스트마다 다른 아티스트 이름 사용
const renderArtist = (name, options = {}) =>
    renderWithProviders(<ArtistPage />, { route: `/artists/${encodeURIComponent(name)}`, path: '/artists/:artistName', ...options })

// 머리의 버튼 줄. 본문까지 다 뜬 뒤에 돌려줌
const headActions = async () => {
    await screen.findByRole('tablist', { name: '아티스트 탭' })
    return within(screen.getByRole('button', { name: '동작 더 보기' }).closest('.mb-cover-head'))
}
const openMore = async (events) => {
    await events.click((await headActions()).getByRole('button', { name: '동작 더 보기' }))
    return within(await screen.findByRole('dialog'))
}

describe('ArtistPage 머리와 사이드', () => {
    const originalShare = navigator.share

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    afterEach(() => {
        navigator.share = originalShare
    })

    it('동작은 머리 버튼 줄에, 사이드에는 내 평점·Apple Music 배지·별점 분포를 고정 없이 둠', async () => {
        mockApi()
        const { events } = renderArtist('가수 하나')

        const head = await headActions()
        // 아티스트 ID·미리듣기 조회가 끝나기 전에는 같은 이름의 비활성 버튼이 먼저 그려지므로 활성화까지 대기
        await waitFor(() => expect(head.getByRole('button', { name: '대표곡 미리듣기' })).toBeEnabled())
        expect(head.getByRole('button', { name: '로그인하고 평가하기' })).toBeEnabled()
        expect(head.getByRole('button', { name: '리스트에 담기' })).toBeEnabled()
        expect(head.getByRole('button', { name: '나중에 듣기' })).toBeEnabled()
        const aside = within(screen.getByRole('complementary'))
        expect(aside.getByRole('radiogroup', { name: '바로 별점 남기기' })).toBeInTheDocument()
        expect(screen.getAllByRole('radiogroup', { name: '바로 별점 남기기' })).toHaveLength(1)
        expect(screen.getByRole('link', { name: 'Apple Music에서 듣기' })).toHaveAttribute('href', 'https://music.apple.com/kr/artist/123')
        expect(await screen.findByRole('list', { name: /별점 분포/ })).toBeInTheDocument()
        expect(screen.getByText('첫 발매')).toBeInTheDocument()
        expect(screen.getByRole('complementary').className).not.toContain('sticky')
        // Apple Music 배지와 미리듣기 출처는 정보 카드 맨 아래, 곡 평가 통계 줄은 없음
        const infoCard = screen.getByRole('region', { name: '정보' })
        expect(within(infoCard).getByRole('link', { name: 'Apple Music에서 듣기' })).toBeInTheDocument()
        expect(within(infoCard).getByText('미리듣기 제공: iTunes')).toBeInTheDocument()
        expect(screen.queryByText('이 아티스트의 곡 찾기')).toBeNull()

        expect(head.getByRole('link', { name: '이 아티스트에서 디깅' })).toHaveAttribute('href', '/dig?seed=artist:123')
        const sheet = await openMore(events)
        expect(sheet.getByRole('button', { name: '링크 복사' })).toBeInTheDocument()
        expect(sheet.queryByText('이 아티스트에서 디깅')).toBeNull()
    })

    it('좁은 화면 홈은 내 평점을 인기 곡 바로 위, 정보를 맨 뒤에 둠', async () => {
        setMediaMatches(BELOW_LG, true)
        mockApi()
        renderArtist('가수 순서')

        await headActions()
        const aside = screen.getByRole('complementary')
        // 내 평점은 DOM 순서부터 인기 곡 앞이고, 사이드를 풀어 정보만 order로 맨 뒤
        expect(aside).toHaveClass('max-lg:contents')
        const topTracks = screen.getByRole('heading', { name: '인기 곡' })
        const rating = screen.getByRole('radiogroup', { name: '바로 별점 남기기' })
        expect(topTracks.compareDocumentPosition(rating) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
        const info = screen.getByRole('region', { name: '정보' })
        expect([...aside.children].find((child) => child.contains(info))).toHaveClass('max-lg:order-1')
    })

    it('좁은 화면의 내 평점은 홈에서는 인기 곡 위, 리뷰 탭에서는 분포 카드 안에 하나만', async () => {
        setMediaMatches(BELOW_LG, true)
        mockApi()
        const { events } = renderArtist('가수 좁은평점', { user: { username: 'me' } })

        await headActions()
        const groups = () => screen.getAllByRole('radiogroup', { name: '바로 별점 남기기' })
        expect(groups()).toHaveLength(1)
        expect(screen.getByRole('complementary')).not.toContainElement(groups()[0])

        await events.click(screen.getByRole('tab', { name: /리뷰/ }))
        const card = (await screen.findAllByRole('heading', { name: '별점 분포' })).map((title) => title.closest('.lg\\:hidden')).find(Boolean)
        expect(groups()).toHaveLength(1)
        expect(card).toContainElement(groups()[0])
    })

    it('비로그인으로 리뷰 쓰기를 누르면 로그인 화면으로 보내고 돌아올 위치를 남김', async () => {
        mockApi()
        const { events, getLocation } = renderArtist('가수 둘')

        await events.click((await headActions()).getByRole('button', { name: '로그인하고 평가하기' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from.pathname).toBe(`/artists/${encodeURIComponent('가수 둘')}`)
    })

    it('로그인 사용자는 내 평가가 있으면 내 평가 수정', async () => {
        mockApi({ '/ratings': { data: { reviewCount: 1, averageRating: 4, distribution, myReview: { id: 7, rating: 4 } } } })
        renderArtist('가수 셋', { user: { username: 'me' } })

        const head = await headActions()
        await waitFor(() => expect(head.getByRole('button', { name: '내 평가 수정' })).toBeEnabled())
        // 머리 별점 줄은 곡·앨범 상세와 같게, 내 평점은 사이드
        expect(head.getByText('4.0')).toBeInTheDocument()
        expect(head.getByText('평가 1개')).toBeInTheDocument()
        expect(screen.getByText('4점으로 평가했습니다.')).toBeInTheDocument()
        expect(screen.queryByText('아티스트 평가')).toBeNull()
    })

    it('별점만 남긴 평가는 리뷰 탭에 카드가 없어도 내 별점에서 지우고, 실패하면 그 자리에 알림', async () => {
        mockApi({ '/ratings': { data: { reviewCount: 1, writtenReviewCount: 0, averageRating: 4, distribution, myReview: { id: 7, rating: 4, headline: '', comment: '' } } } })
        api.delete.mockRejectedValueOnce({ response: { data: { message: '잠시 지울 수 없습니다.' } } })
        const { events } = renderArtist('가수 셋', { user: { username: 'me' } })

        await waitFor(() => expect(screen.getByText('4점으로 평가했습니다.')).toBeInTheDocument())
        await events.click(screen.getByRole('tab', { name: '리뷰 0' }))
        expect(await screen.findByText('아직 글로 남긴 리뷰가 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('article')).toBeNull()

        await events.click(screen.getByRole('button', { name: '삭제' }))
        const confirm = screen.getByRole('group', { name: '내 평가를 삭제하시겠습니까?' })
        await events.click(within(confirm).getByRole('button', { name: '삭제' }))
        expect(await screen.findByText('잠시 지울 수 없습니다.')).toBeInTheDocument()
        expect(api.delete).toHaveBeenCalledWith('/api/reviews/7')
    })

    it('내 평점 별을 누르면 1탭으로 즉시 평점을 남기고 되돌리기 토스트를 보임', async () => {
        mockApi()
        api.post.mockResolvedValueOnce({ data: { id: 91, rating: 4.5, headline: '', comment: '' } })
        api.delete.mockResolvedValueOnce({})
        const { events } = renderArtist('가수 즉시별점', { user: { username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(ratingGroup).not.toHaveAttribute('aria-busy', 'true'))

        await events.click(within(ratingGroup).getByRole('radio', { name: '4.5점' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith(
            expect.stringContaining('/reviews?artistId=123'),
            { rating: 4.5, headline: '', comment: '' },
        ))
        expect(await screen.findAllByText('4.5점으로 평가했습니다.')).not.toHaveLength(0)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/91'))
        expect(await screen.findByText('별점 기록을 되돌렸습니다.')).toBeInTheDocument()
    })

    it('되돌리기가 실패하면 오류 토스트로 알리고 평점 요약을 서버 값으로 다시 받음', async () => {
        mockApi()
        api.post.mockResolvedValueOnce({ data: { id: 92, rating: 3, headline: '', comment: '' } })
        api.delete.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        const { events } = renderArtist('가수 되돌리기실패', { user: { username: 'me' } })
        const ratingCalls = () => api.get.mock.calls.filter(([url]) => url.split('?')[0].endsWith('/ratings')).length

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(ratingGroup).not.toHaveAttribute('aria-busy', 'true'))
        await events.click(within(ratingGroup).getByRole('radio', { name: '3점' }))
        expect(await screen.findAllByText('3점으로 평가했습니다.')).not.toHaveLength(0)
        const before = ratingCalls()

        await events.click(screen.getByRole('button', { name: '되돌리기' }))

        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/92'))
        expect(await screen.findByRole('alert')).toHaveTextContent('별점을 되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(screen.queryByText('별점 기록을 되돌렸습니다.')).not.toBeInTheDocument()
        await waitFor(() => expect(ratingCalls()).toBeGreaterThan(before))
    })

    it('배경 사진이 있으면 뒤로 단추도 곡·앨범 상세처럼 사진 머리 안', async () => {
        mockApi({ '/profile': { data: { itunesArtistId: 123, imageStatus: 'NONE', banner: BANNER } } })
        const { container } = renderArtist('가수 띠뒤로')

        await waitFor(() => expect(container.querySelector('img[srcset]')).not.toBeNull())
        const head = container.querySelector('.mb-cover-head')
        expect(head).toContainElement(container.querySelector('img[srcset]'))
        expect(head).toContainElement(screen.getByRole('button', { name: '음악' }))
    })

    it('키보드로 고른 별점은 Enter에서 한 번 저장하고, 실패하면 초점을 둔 채 오류를 알림', async () => {
        mockApi()
        api.post.mockRejectedValueOnce(new Error('Network Error'))
        const { events } = renderArtist('가수 키보드', { user: { username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(ratingGroup).not.toHaveAttribute('aria-busy'))
        within(ratingGroup).getByRole('radio', { name: '0.5점' }).focus()
        await events.keyboard('{ArrowLeft}{Enter}')

        expect(await screen.findByText('별점을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledTimes(1)
        expect(ratingGroup).toContainElement(document.activeElement)
        expect(within(ratingGroup).getByRole('radio', { name: '5점' })).not.toBeChecked()
    })

    it('로그인하고 돌아오면 고른 별점을 평가 창에 채워 엶', async () => {
        mockApi()
        renderArtist('가수 이어하기', {
            route: { pathname: `/artists/${encodeURIComponent('가수 이어하기')}`, state: { resumeRating: 2.5 } },
            user: { username: 'me' },
        })

        const dialog = within(await screen.findByRole('dialog'))
        expect(dialog.getByRole('radio', { name: '2.5점' })).toBeChecked()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('비로그인으로 내 평점 별을 누르면 로그인 화면으로 이동', async () => {
        mockApi()
        const { events, getLocation } = renderArtist('가수 비로그인별점')

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(ratingGroup).not.toHaveAttribute('aria-busy', 'true'))

        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))

        expect(getLocation().pathname).toBe('/login')
        expect(api.post).not.toHaveBeenCalled()
    })

    it('아티스트 ID를 확인하지 못하면 리뷰를 막고 안내하며 배지와 분포를 숨김', async () => {
        mockApi({ '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } } })
        renderArtist('가수 넷')

        expect(await screen.findByText('아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.')).toBeInTheDocument()
        const head = await headActions()
        expect(head.getByRole('button', { name: '로그인하고 평가하기' })).toBeDisabled()
        expect(head.getByRole('button', { name: '나중에 듣기' })).toBeDisabled()
        expect(head.getByRole('button', { name: '리스트에 담기' })).toBeDisabled()
        expect(screen.queryByRole('radiogroup', { name: '바로 별점 남기기' })).toBeNull()
        expect(screen.queryByRole('link', { name: 'Apple Music에서 듣기' })).toBeNull()
        expect(screen.queryByRole('list', { name: /별점 분포/ })).toBeNull()
        expect(head.getByRole('button', { name: '이 아티스트에서 디깅' })).toBeDisabled()
    })

    it('미리듣기가 없으면(204) 미리듣기 단추를 그리지 않음', async () => {
        mockApi({ '/api/music/previews/artists': { status: 204, data: '' } })
        renderArtist('가수 다섯')

        const head = await headActions()
        await waitFor(() => expect(head.queryByRole('button', { name: '대표곡 미리듣기' })).toBeNull())
    })

    it('공유를 지원하지 않으면 공유 항목을 그리지 않고, 지원하면 ID가 든 주소로 공유', async () => {
        delete navigator.share
        mockApi()
        const first = renderArtist('가수 여섯')
        expect((await openMore(first.events)).queryByRole('button', { name: '공유' })).toBeNull()
        first.unmount()

        navigator.share = vi.fn().mockResolvedValue(undefined)
        const { events } = renderArtist('가수 일곱')
        await events.click((await openMore(events)).getByRole('button', { name: '공유' }))

        expect(navigator.share).toHaveBeenCalledWith({
            title: '가수 일곱',
            url: `${window.location.origin}/artists/${encodeURIComponent('가수 일곱')}?id=123`,
        })
    })

    it('링크 복사는 ID가 든 주소를 복사하고 토스트로 알림', async () => {
        mockApi()
        const { events } = renderArtist('가수 여덟')
        // userEvent가 클립보드를 가짜로 바꾸므로 setup 이후에 감시
        const writeText = vi.spyOn(navigator.clipboard, 'writeText')

        await events.click((await openMore(events)).getByRole('button', { name: '링크 복사' }))

        expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/artists/${encodeURIComponent('가수 여덟')}?id=123`)
        expect(await screen.findByText('링크를 복사했습니다.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('홈이 아닌 탭에서는 좁은 화면에서 사이드를 숨김', async () => {
        mockApi()
        renderWithProviders(<ArtistPage />, { route: '/artists/x?tab=albums', path: '/artists/:artistName' })

        await headActions()
        expect(screen.getByRole('complementary').className).toContain('hidden lg:block')
    })

    it('로그인 사용자는 나중에 듣기를 담고 풀며 단추 이름이 바뀜', async () => {
        let listenLater = false
        mockApi({ '/status': { get data() { return { listenLater } } } })
        api.put.mockImplementation(() => { listenLater = true; return Promise.resolve({}) })
        api.delete.mockImplementation(() => { listenLater = false; return Promise.resolve({}) })
        const { events } = renderArtist('가수 아홉', { user: { username: 'me' } })

        const head = await headActions()
        await events.click(head.getByRole('button', { name: '나중에 듣기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/artist/123')
        const undo = await head.findByRole('button', { name: '나중에 듣기 해제' })
        expect(await screen.findByText('나중에 듣기에 담았습니다.')).toBeInTheDocument()

        await events.click(undo)
        expect(api.delete).toHaveBeenCalledWith('/api/users/me/listen-later/artist/123')
        expect(await head.findByRole('button', { name: '나중에 듣기' })).toBeEnabled()
    })

    // 주소가 suffix로 끝나는 조회의 응답을 붙잡아 둠
    const hold = (suffix) => {
        const fallback = api.get.getMockImplementation()
        const held = {}
        api.get.mockImplementation((url, config) => (url.split('?')[0].endsWith(suffix)
            ? new Promise((resolve) => { held.release = (data) => resolve({ data }) })
            : fallback(url, config)))
        return held
    }

    it('내 평가를 확인하기 전에는 평가하기를 잠가, 이미 쓴 리뷰를 모른 채 빈 창이 열리지 않게 함', async () => {
        mockApi()
        const held = hold('/ratings')
        const { events } = renderArtist('가수 잠금 하나', { user: { username: 'me' } })
        const head = await headActions()

        const button = head.getByRole('button', { name: '첫 평가 남기기' })
        expect(button).toBeDisabled()
        await events.click(button)
        expect(screen.queryByRole('dialog')).toBeNull()

        await act(async () => held.release({ reviewCount: 1, averageRating: 4, distribution, myReview: { id: 7, rating: 4, headline: '', comment: '이미 쓴 리뷰' } }))
        await events.click(await head.findByRole('button', { name: '내 평가 수정' }))
        expect(within(screen.getByRole('dialog')).getByLabelText(/^리뷰/)).toHaveValue('이미 쓴 리뷰')
    })

    it('나중에 듣기는 담았는지 처음 확인하는 동안 잠금', async () => {
        mockApi()
        const held = hold('/status')
        renderArtist('가수 잠금 둘', { user: { username: 'me' } })
        const head = await headActions()

        expect(head.getByRole('button', { name: '나중에 듣기' })).toBeDisabled()
        await act(async () => held.release({ listenLater: true }))
        expect(await head.findByRole('button', { name: '나중에 듣기 해제' })).toBeEnabled()
    })

    it('비로그인은 조회 중에도 평가하기와 나중에 듣기를 잠그지 않음', async () => {
        mockApi()
        hold('/ratings')
        renderArtist('가수 잠금 셋')
        const head = await headActions()

        expect(head.getByRole('button', { name: '로그인하고 평가하기' })).toBeEnabled()
        expect(head.getByRole('button', { name: '나중에 듣기' })).toBeEnabled()
    })

    it('머리 별점은 반올림한 별 대신 보이는 평균과 같은 값 하나만 읽음', async () => {
        mockApi({ '/ratings': { data: { reviewCount: 7, averageRating: 4.3, distribution, myReview: null } } })
        renderArtist('가수 낭독')
        const head = await headActions()

        expect(await head.findByText('5점 만점에 4.3점')).toBeInTheDocument()
        expect(head.queryByRole('img', { name: /5점 만점에/ })).toBeNull()
    })

    it('주소로 바로 들어와 탭을 바꾼 뒤에도 뒤로는 앱 밖이 아니라 음악으로 감', async () => {
        mockApi()
        const { events, getLocation } = renderArtist('가수 뒤로')
        await headActions()

        await events.click(screen.getByRole('tab', { name: '앨범' }))
        await events.click(screen.getByRole('tab', { name: '공연' }))
        expect(getLocation().search).toBe('?tab=concerts')
        await events.click(screen.getByRole('button', { name: '음악' }))
        expect(getLocation().pathname).toBe('/songs')
    })

    it('휴대폰에서 볼 짧은 이름이 둥근 단추마다 있음', async () => {
        mockApi()
        renderArtist('가수 이름표')
        const head = await headActions()

        expect(['리스트에 담기', '나중에 듣기', '동작 더 보기'].map((name) => head.getByRole('button', { name }).textContent)).toEqual(['리스트', '나중에', '더 보기'])
    })

    it('비로그인으로 나중에 듣기·리스트에 담기를 누르면 로그인 화면으로 보냄', async () => {
        mockApi()
        const { events, getLocation } = renderArtist('가수 열')

        await events.click((await headActions()).getByRole('button', { name: '리스트에 담기' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.prompt).toMatchObject({ title: '가수 열', shape: 'round', message: '로그인하면 이 아티스트를 리스트에 담을 수 있습니다.' })
        expect(api.get.mock.calls.some(([url]) => url.includes('/status'))).toBe(false)
    })

    it('로그인 사용자가 리스트에 담기를 누르면 아티스트 종류로 내 리스트를 조회하는 대화상자를 엶', async () => {
        mockApi()
        const { events } = renderArtist('가수 열하나', { user: { username: 'me' } })

        await events.click((await headActions()).getByRole('button', { name: '리스트에 담기' }))

        expect(await screen.findByRole('dialog')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/me/lists', { params: { type: 'ARTIST', itunesId: 123 } })
    })

    it('위키데이터 정보가 있으면 결성·출신·멤버·레이블·웹사이트·SNS·출처 행을 순서대로 보임', async () => {
        const members = Array.from({ length: 8 }, (_, index) => ({ name: `멤버${index + 1}`, itunesArtistId: index === 0 ? 55 : null }))
        mockApi({
            '/profile': {
                data: {
                    itunesArtistId: 123,
                    imageStatus: 'NONE',
                    infoStatus: 'FOUND',
                    info: {
                        wikidataId: 'Q42',
                        kind: 'GROUP',
                        beginDate: '2013-06-01',
                        beginPrecision: 'MONTH',
                        origin: '서울, 대한민국',
                        website: 'https://www.example.com/home',
                        instagram: 'group.official',
                        youtubeChannelId: null,
                        x: 'group_x',
                        members,
                        memberTotal: 8,
                        memberOf: [],
                        labels: ['레이블 하나', '레이블 둘'],
                    },
                },
            },
        })
        renderArtist('가수 열둘')

        const card = await screen.findByRole('region', { name: '정보' })
        const terms = within(card).getAllByRole('term').map((term) => term.textContent)
        expect(terms).toEqual(['결성', '출신', '멤버', '레이블', '첫 발매', '앨범', '웹사이트', 'SNS', '출처'])
        expect(within(card).getByText('2013년 6월')).toBeInTheDocument()
        expect(within(card).getByText('서울, 대한민국')).toBeInTheDocument()
        expect(within(card).getByRole('link', { name: '멤버1' })).toHaveAttribute('href', '/artists/%EB%A9%A4%EB%B2%841?id=55')
        expect(within(card).queryByText(/멤버7/)).toBeNull()
        expect(within(card).getByText(/외 2명/)).toBeInTheDocument()
        expect(within(card).getByText('레이블 하나, 레이블 둘')).toBeInTheDocument()
        expect(within(card).getByRole('link', { name: /example\.com/ })).toHaveAttribute('href', 'https://www.example.com/home')
        expect(within(card).getByRole('link', { name: /Instagram/ })).toHaveAttribute('href', 'https://www.instagram.com/group.official/')
        expect(within(card).getByRole('link', { name: /^X/ })).toHaveAttribute('href', 'https://x.com/group_x')
        expect(within(card).queryByRole('link', { name: /^YouTube(?! Music)/ })).toBeNull()
        expect(within(card).getByRole('link', { name: /Wikidata/ })).toHaveAttribute('href', 'https://www.wikidata.org/wiki/Q42')
    })

    it('사람은 출생과 소속 그룹으로 표기하고 위키데이터 정보가 없으면 iTunes 행과 출처만', async () => {
        mockApi({
            '/profile': {
                data: {
                    itunesArtistId: 123,
                    imageStatus: 'NONE',
                    infoStatus: 'FOUND',
                    info: {
                        wikidataId: 'Q7', kind: 'PERSON', beginDate: '1993-05-16', beginPrecision: 'DAY',
                        members: [], memberTotal: 0, memberOf: [{ name: '그룹', itunesArtistId: 9 }], labels: [],
                    },
                },
            },
        })
        const { unmount } = renderArtist('가수 열셋')
        const card = await screen.findByRole('region', { name: '정보' })
        expect(within(card).getByText('출생')).toBeInTheDocument()
        expect(within(card).getByText('1993년 5월 16일')).toBeInTheDocument()
        expect(within(card).getByText('소속 그룹')).toBeInTheDocument()
        unmount()

        mockApi()
        renderArtist('가수 열넷')
        const plain = await screen.findByRole('region', { name: '정보' })
        expect(within(plain).getAllByRole('term').map((term) => term.textContent)).toEqual(['첫 발매', '앨범', '출처'])
        expect(within(plain).getByText('iTunes')).toBeInTheDocument()
    })

    it('비슷한 아티스트는 행 전체 링크로 보이고 평가가 있을 때만 보조 줄, 아래에 ListenBrainz 출처', async () => {
        mockApi({
            '/similar': {
                data: {
                    status: 'FOUND',
                    items: [
                        { itunesArtistId: 31, name: '닮은 가수', image: null, reviewCount: 12, averageRating: 4.25 },
                        { itunesArtistId: 32, name: '조용한 가수', image: null, reviewCount: 0, averageRating: 0 },
                    ],
                },
            },
        })
        renderArtist('가수 열다섯')

        // 넓은 화면 사이드와 좁은 화면 하단에 같은 목록. CSS로 한쪽만 보임
        const sections = await screen.findAllByRole('region', { name: '비슷한 아티스트' })
        expect(sections).toHaveLength(2)
        const section = within(sections[0])
        const rows = await section.findAllByRole('link', { name: /가수/ })
        expect(rows.map((row) => row.getAttribute('href'))).toEqual([
            expect.stringContaining('31'),
            expect.stringContaining('32'),
        ])
        expect(rows[0]).toHaveTextContent('4.3 · 평가 12')
        expect(rows[1]).toHaveTextContent(/^조용한 가수$/)
        const credit = section.getByRole('link', { name: /ListenBrainz/ })
        expect(credit).toHaveAttribute('href', 'https://listenbrainz.org')
        expect(credit).toHaveAttribute('target', '_blank')
        expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/similar'), expect.objectContaining({ params: { artistId: 123 }, background: true }))
    })

    it('비슷한 아티스트가 없거나 기능이 꺼져 있으면 구역째 숨김', async () => {
        mockApi({ '/similar': { data: { status: 'DISABLED', items: [] } } })
        renderArtist('가수 열여섯')

        await screen.findByRole('region', { name: '정보' })
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/similar'), expect.anything()))
        await waitFor(() => expect(screen.queryByRole('heading', { name: '비슷한 아티스트' })).toBeNull())
    })

    it('아티스트 ID를 확인하지 못하면 비슷한 아티스트를 조회하지 않음', async () => {
        mockApi({ '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } } })
        renderArtist('가수 열일곱')

        await screen.findByText('아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.')
        expect(screen.queryByRole('heading', { name: '비슷한 아티스트' })).toBeNull()
        expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/similar'), expect.anything())
    })
})

describe('ArtistPage 앨범', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    const albumCalls = () => api.get.mock.calls.filter(([url]) => url.split('?')[0].endsWith('/albums'))

    it('주소에 ID가 없으면 프로필이 찾은 아티스트 ID로 앨범을 조회', async () => {
        mockApi()
        renderArtist('가수 앨범 하나')

        await waitFor(() => expect(albumCalls()).toHaveLength(1))
        expect(albumCalls()[0][1].params).toEqual({ artistId: 123 })
        expect(await screen.findByText('첫 앨범')).toBeInTheDocument()
    })

    it('주소에 ID가 있으면 프로필을 기다리지 않고 그 ID로 조회', async () => {
        mockApi()
        renderArtist('가수 앨범 둘', { route: `/artists/${encodeURIComponent('가수 앨범 둘')}?id=55` })

        await waitFor(() => expect(albumCalls()).toHaveLength(1))
        expect(albumCalls()[0][1].params).toEqual({ artistId: '55' })
    })

    const discography = [
        { collectionId: 1, collectionName: '새 싱글 - Single', releaseDate: '2025-05-01' },
        { collectionId: 2, collectionName: '정규 2집', releaseDate: '2024-01-01' },
        { collectionId: 3, collectionName: '미니 - EP', releaseDate: '2023-01-01' },
        { collectionId: 4, collectionName: '정규 1집', releaseDate: '2020-01-01' },
        ...[5, 6, 7, 8, 9].map((id) => ({ collectionId: id, collectionName: `싱글 ${id} - Single`, releaseDate: `201${id}-01-01` })),
    ]
    const sectionItems = (name) => within(screen.getByRole('heading', { name }).closest('section')).getAllByRole('listitem')

    it('앨범 탭은 정규 앨범과 싱글 및 EP를 나눠 최신순으로 보이고, 앨범 수는 정규 앨범만 셈', async () => {
        mockApi({ '/albums': { data: discography } })
        renderArtist('가수 앨범 넷', { route: `/artists/${encodeURIComponent('가수 앨범 넷')}?tab=albums` })

        await screen.findByRole('heading', { name: '싱글 및 EP' })
        expect(sectionItems('앨범').map((item) => item.textContent)).toEqual(['정규 2집앨범 · 2024', '정규 1집앨범 · 2020'])
        expect(sectionItems('싱글 및 EP')).toHaveLength(7)
        expect(sectionItems('싱글 및 EP')[1]).toHaveTextContent('미니EP · 2023')
        expect(screen.getByText('2장')).toBeInTheDocument()
    })

    it('홈 탭은 앨범과 싱글 및 EP를 4개씩만 보이고 전체 보기로 앨범 탭을 엶', async () => {
        mockApi({ '/albums': { data: discography } })
        const { events } = renderArtist('가수 앨범 다섯')

        await screen.findByRole('button', { name: '싱글 및 EP 모두 보기' })
        expect(sectionItems('앨범')).toHaveLength(2)
        expect(sectionItems('싱글 및 EP')).toHaveLength(4)
        await events.click(screen.getByRole('button', { name: '싱글 및 EP 모두 보기' }))
        expect(await screen.findByRole('tab', { name: '앨범', selected: true })).toBeInTheDocument()
        expect(sectionItems('싱글 및 EP')).toHaveLength(7)
    })

    it('전체 보기는 보던 위치가 아니라 고른 구역 머리로 이동', async () => {
        const scrolled = []
        const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function record(options) {
            scrolled.push({ element: this, options })
        })
        try {
            mockApi({ '/albums': { data: discography } })
            const { events } = renderArtist('가수 앨범 일곱')

            await events.click(await screen.findByRole('button', { name: '싱글 및 EP 모두 보기' }))
            await waitFor(() => expect(scrolled).toHaveLength(1))
            expect(scrolled[0].element).toBe(screen.getByRole('heading', { name: '싱글 및 EP' }).closest('section'))
            expect(scrolled[0].options).toEqual({ block: 'start', behavior: 'smooth' })

            await events.click(screen.getByRole('tab', { name: '홈' }))
            await events.click(await screen.findByRole('button', { name: '앨범 모두 보기' }))
            await waitFor(() => expect(scrolled).toHaveLength(2))
            expect(scrolled[1].element.nextElementSibling).toBe(screen.getByRole('tablist', { name: '아티스트 탭' }))

            // 탭을 직접 고를 때는 위치를 건드리지 않음
            await events.click(screen.getByRole('tab', { name: '홈' }))
            await events.click(screen.getByRole('tab', { name: '앨범' }))
            expect(scrolled).toHaveLength(2)
        } finally {
            spy.mockRestore()
        }
    })

    it('인기 리뷰·다가오는 공연의 더 보기도 그 탭 머리로 이동', async () => {
        const scrolled = []
        const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function record() {
            scrolled.push(this)
        })
        try {
            mockApi({
                '/concerts': { data: [{ kopisId: 'PF1', title: '내한 공연', startDate: '2099-01-01', endDate: '2099-01-01', venue: '공연장' }] },
                '/reviews': { data: { content: [{ id: 1, title: '좋다', content: '좋다', rating: 4, user: { username: 'a' }, createdAt: '2026-12-01T00:00:00' }], last: true } },
            })
            const { events } = renderArtist('가수 앨범 여덟')
            const tabsTop = () => screen.getByRole('tablist', { name: '아티스트 탭' }).previousElementSibling

            await events.click(await screen.findByRole('button', { name: '다가오는 공연 모두 보기' }))
            await waitFor(() => expect(scrolled).toEqual([tabsTop()]))
            expect(screen.getByRole('tab', { name: '공연', selected: true })).toBeInTheDocument()

            await events.click(screen.getByRole('tab', { name: '홈' }))
            await events.click(await screen.findByRole('button', { name: '인기 리뷰 모두 보기' }))
            await waitFor(() => expect(scrolled).toHaveLength(2))
            expect(scrolled[1]).toBe(tabsTop())
        } finally {
            spy.mockRestore()
        }
    })

    const tracks = (count) => Array.from({ length: count }, (_, index) => ({
        id: null, itunesTrackId: 700 + index, title: `인기 ${index + 1}`, album: '첫 앨범', reviewCount: 0, previewUrl: `https://example.test/${index}.m4a`,
    }))

    it('홈의 인기 곡은 다섯 곡만 보이고, 더 있으면 전체 화면으로 이어짐', async () => {
        mockApi({ '/123/songs': songsResponse(tracks(6)) })
        renderArtist('가수 인기 하나')

        expect(await screen.findByText('인기 5')).toBeInTheDocument()
        expect(screen.queryByText('인기 6')).toBeNull()
        expect(screen.getByRole('link', { name: '인기 곡 모두 보기' })).toHaveAttribute('href', '/artists/123/songs')
    })

    it('인기 곡이 다섯 곡 이하면 전체 보기를 두지 않음', async () => {
        mockApi({ '/123/songs': songsResponse(tracks(5)) })
        renderArtist('가수 인기 둘')

        expect(await screen.findByText('인기 5')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '인기 곡 모두 보기' })).toBeNull()
    })

    it('아티스트 ID를 모르면 이름으로 저장된 곡만 보이고 전체 보기는 없음', async () => {
        mockApi({
            '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } },
            '/top-tracks': { data: tracks(6) },
        })
        renderArtist('가수 인기 셋')

        expect(await screen.findByText('인기 5')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '인기 곡 모두 보기' })).toBeNull()
    })

    it('미리듣기 주소가 없는 인기 곡은 누르면 그 곡의 미리듣기를 조회', async () => {
        mockApi({
            '/123/songs': songsResponse([{ id: 1, itunesTrackId: 701, title: '첫 곡', album: '첫 앨범', reviewCount: 0 }]),
            '/api/music/previews/songs': { status: 200, data: { itunesTrackId: 701, title: '첫 곡', artist: '가수', previewUrl: 'https://example.test/701.m4a' } },
        })
        const { events } = renderArtist('가수 앨범 아홉')

        await events.click(await screen.findByRole('button', { name: '첫 곡 미리듣기' }))
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/music/previews/songs/701'))
    })

    it('정규 앨범이 없으면 싱글 및 EP 구역만 보임', async () => {
        mockApi({ '/albums': { data: [discography[0]] } })
        renderArtist('가수 앨범 여섯', { route: `/artists/${encodeURIComponent('가수 앨범 여섯')}?tab=albums` })

        await screen.findByRole('heading', { name: '싱글 및 EP' })
        expect(screen.queryByRole('heading', { name: '앨범' })).toBeNull()
        expect(screen.queryByText('앨범 정보가 없습니다')).toBeNull()
    })

    it('아티스트 ID를 끝내 못 찾으면 이름만으로 조회', async () => {
        mockApi({ '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } } })
        renderArtist('가수 앨범 셋')

        await waitFor(() => expect(albumCalls()).toHaveLength(1))
        expect(albumCalls()[0][1].params).toEqual(undefined)
    })
})

describe('ArtistPage 홈 구성', () => {
    beforeEach(() => {
        api.get.mockReset()
        clearListSnapshots()
    })

    const review = (id, rating = 4) => ({ id, headline: `감상 ${id}`, comment: `본문 ${id}`, rating, username: `user${id}`, createdAt: '2026-12-01T00:00:00' })
    const list = (id) => ({ id, title: `담은 리스트 ${id}`, description: '', itemCount: 4, likeCount: 2, commentCount: 0, previewImages: [], owner: { id: 3, username: 'june' } })
    const FULL = {
        '/123/songs': songsResponse([{ id: 1, itunesTrackId: 701, title: '첫 곡', album: '첫 앨범', reviewCount: 0 }]),
        '/albums': { data: [
            { collectionId: 1, collectionName: '정규 1집', releaseDate: '2024-01-01' },
            { collectionId: 2, collectionName: '새 싱글 - Single', releaseDate: '2025-05-01' },
        ] },
        '/concerts': { data: [{ kopisId: 'PF1', title: '내한 공연', startDate: '2099-01-01', endDate: '2099-01-01', venue: '공연장' }] },
        '/ratings': { data: { reviewCount: 6, writtenReviewCount: 6, averageRating: 4, distribution: [{ rating: 4, count: 4 }, { rating: 3, count: 2 }], myReview: null } },
        '/reviews': { data: { content: [1, 2, 3, 4, 5].map((id) => review(id)), last: false } },
        '/lists': { data: [list(11), list(12)] },
    }
    const LISTS = '이 아티스트가 담긴 리스트'
    // 본문의 구역 제목만. 옆 칸(내 평점·정보)은 제외
    const sections = () => screen.getAllByRole('heading', { level: 2 })
        .filter((heading) => !heading.closest('aside') && heading.textContent !== '비슷한 아티스트')
        .map((heading) => heading.textContent)
    const getCalls = (suffix) => api.get.mock.calls.filter(([url]) => url.split('?')[0].endsWith(suffix))

    it('홈은 인기 곡 → 공연 → 앨범 → 싱글 및 EP → 인기 리뷰 → 담긴 리스트 순서', async () => {
        mockApi(FULL)
        renderArtist('홈 순서')

        expect(await screen.findByRole('heading', { name: LISTS })).toBeInTheDocument()
        expect(sections()).toEqual(['인기 곡', '다가오는 공연', '앨범', '싱글 및 EP', '인기 리뷰', LISTS])
    })

    it('인기 리뷰는 다섯 개를 받아 lg 미만에서는 셋까지만 보임', async () => {
        mockApi(FULL)
        renderArtist('홈 리뷰 수')

        const cards = within((await screen.findByRole('heading', { name: '인기 리뷰' })).closest('section')).getAllByRole('article')
        expect(cards).toHaveLength(5)
        expect(cards.map((card) => card.closest('.max-lg\\:hidden') !== null)).toEqual([false, false, false, true, true])
        expect(getCalls('/reviews').find(([url]) => url.includes('sort=popular'))[1].params).toEqual({ page: 0, size: 5 })
    })

    it('앨범 선반은 네 장이 좁아지는 lg에서만 셋이고 넷째를 숨김', async () => {
        mockApi(FULL)
        renderArtist('홈 선반')

        const shelf = within((await screen.findByRole('heading', { name: '앨범' })).closest('section')).getByRole('list')
        expect(shelf).toHaveClass('md:grid-cols-4', 'lg:grid-cols-3', 'xl:grid-cols-4', 'lg:max-xl:[&>li:nth-child(4)]:hidden')
    })

    it('담긴 리스트는 아티스트 ID로 셋까지 받고 제목으로 그 리스트를 엶', async () => {
        mockApi(FULL)
        renderArtist('홈 리스트')

        const section = within(await screen.findByRole('region', { name: LISTS }))
        expect(getCalls('/lists').map(([url]) => url)).toEqual([`/api/artists/${encodeURIComponent('홈 리스트')}/lists?artistId=123&size=3`])
        expect(section.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual(['담은 리스트 11', '담은 리스트 12'])
        expect(section.getByRole('link', { name: '담은 리스트 11' })).toHaveAttribute('href', '/lists/11')
    })

    it('담긴 리스트가 없거나 아티스트 ID를 모르면 구역째 숨기고, ID가 없으면 묻지도 않음', async () => {
        mockApi({ ...FULL, '/lists': { data: [] } })
        const none = renderArtist('홈 리스트 없음')
        await screen.findByRole('heading', { name: '인기 리뷰' })
        await waitFor(() => expect(getCalls('/lists')).toHaveLength(1))
        expect(screen.queryByRole('heading', { name: LISTS })).toBeNull()
        none.unmount()

        api.get.mockReset()
        mockApi({ ...FULL, '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } }, '/top-tracks': { data: [] } })
        renderArtist('홈 리스트 모름')
        await screen.findByText('아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.')
        expect(getCalls('/lists')).toHaveLength(0)
        expect(screen.queryByRole('heading', { name: LISTS })).toBeNull()
    })

    it('담긴 리스트를 받지 못하면 그 구역에서만 알리고 다시 시도', async () => {
        mockApi(FULL)
        const fallback = api.get.getMockImplementation()
        let fail = true
        api.get.mockImplementation((url, config) => (fail && url.split('?')[0].endsWith('/lists')
            ? Promise.reject(new Error('Network Error'))
            : fallback(url, config)))
        const { events } = renderArtist('홈 리스트 실패')

        const section = within(await screen.findByRole('region', { name: LISTS }))
        expect(section.getByRole('alert')).toHaveTextContent('리스트를 불러오지 못했습니다.')
        expect(screen.getByRole('heading', { name: '인기 리뷰' })).toBeInTheDocument()
        fail = false
        await events.click(section.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('link', { name: '담은 리스트 11' })).toBeInTheDocument()
    })

    describe('글 리뷰가 하나도 없을 때', () => {
        const EMPTY = {
            ...FULL,
            '/ratings': { data: { reviewCount: 2, writtenReviewCount: 0, averageRating: 4, distribution, myReview: null } },
            '/reviews': { data: { content: [], last: true } },
        }
        const PROMPT = '아직 글로 남긴 리뷰가 없습니다.'

        it('첫 리뷰를 권하고, 누르면 평가 창을 엶', async () => {
            mockApi(EMPTY)
            const { events } = renderArtist('첫 리뷰 하나', { user: { username: 'me' } })

            expect(await screen.findByText(PROMPT)).toBeInTheDocument()
            expect(screen.getByRole('heading', { level: 2, name: '인기 리뷰' })).toBeInTheDocument()
            expect(screen.queryByRole('button', { name: '인기 리뷰 모두 보기' })).toBeNull()
            await events.click(screen.getByRole('button', { name: '리뷰 쓰기' }))
            expect(await screen.findByRole('dialog')).toBeInTheDocument()
        })

        it('비로그인은 로그인 화면으로 보냄', async () => {
            mockApi(EMPTY)
            const { events, getLocation } = renderArtist('첫 리뷰 둘')

            await events.click(await screen.findByRole('button', { name: '로그인하고 리뷰 쓰기' }))
            expect(getLocation().pathname).toBe('/login')
        })

        it.each([
            ['리뷰를 받지 못함', '/reviews', () => Promise.reject(new Error('Network Error'))],
            ['리뷰를 받는 중', '/reviews', () => new Promise(() => {})],
            ['평가 요약을 받지 못함', '/ratings', () => Promise.reject(new Error('Network Error'))],
            ['평가 요약을 받는 중', '/ratings', () => new Promise(() => {})],
        ])('%s이면 권하지 않음', async (name, suffix, respond) => {
            mockApi(EMPTY)
            const fallback = api.get.getMockImplementation()
            api.get.mockImplementation((url, config) => (url.split('?')[0].endsWith(suffix) ? respond() : fallback(url, config)))
            renderArtist(`첫 리뷰 ${name}`)

            expect(await screen.findByRole('heading', { name: LISTS })).toBeInTheDocument()
            expect(screen.queryByText(PROMPT)).toBeNull()
            expect(screen.queryByRole('heading', { name: '인기 리뷰' })).toBeNull()
        })

        it('아티스트 ID를 모르면 권하지 않음', async () => {
            mockApi({ ...EMPTY, '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } }, '/top-tracks': { data: [] } })
            renderArtist('첫 리뷰 모름')

            await screen.findByText('아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.')
            expect(screen.queryByText(PROMPT)).toBeNull()
        })
    })

    describe('별점 필터', () => {
        // 리뷰 목록은 서버처럼 별점으로 거름
        const mockFiltered = (overrides) => {
            mockApi({ ...FULL, ...overrides })
            const fallback = api.get.getMockImplementation()
            api.get.mockImplementation((url, config) => {
                if (!url.split('?')[0].endsWith('/reviews')) return fallback(url, config)
                const rating = new URLSearchParams(url.split('?')[1]).get('rating')
                const all = [review(1, 4), review(2, 3)]
                return Promise.resolve({ data: { content: rating ? all.filter((item) => String(item.rating) === rating) : all, last: true } })
            })
        }
        const sideBar = (name) => within(screen.getByRole('complementary')).findByRole('button', { name })
        const inPanel = () => within(screen.getByRole('tabpanel'))
        function Back() {
            const navigate = useNavigate()
            return <button type="button" onClick={() => navigate(-1)}>브라우저 뒤로</button>
        }

        it('홈에서 막대를 누르면 ID를 둔 채 새 기록으로 그 별점의 리뷰 탭을 열고, 뒤로 가면 홈의 누른 막대로 돌아옴', async () => {
            mockFiltered()
            const name = encodeURIComponent('필터 하나')
            const { events, getLocation } = renderWithProviders(<><ArtistPage /><Back /></>, { route: `/artists/${name}?id=123`, path: '/artists/:artistName' })

            await headActions()
            await events.click(await sideBar('3점 2명'))
            expect(getLocation().search).toBe('?id=123&tab=reviews&rating=3')
            expect(await screen.findByRole('tab', { name: '리뷰 6', selected: true })).toBeInTheDocument()
            expect(await inPanel().findByText('감상 2')).toBeInTheDocument()
            expect(inPanel().queryByText('감상 1')).toBeNull()
            expect(screen.getByRole('button', { name: '3점 필터 해제' })).toBeInTheDocument()

            await events.click(await sideBar('4점 4명'))
            expect(getLocation().search).toBe('?id=123&tab=reviews&rating=4')
            await events.click(screen.getByRole('button', { name: '브라우저 뒤로' }))
            expect(getLocation().search).toBe('?id=123')
            expect(await sideBar('3점 2명')).toHaveFocus()
        })

        it('주소의 별점으로 그대로 열리고, 탭을 옮기면 주소에서 지우며, 다른 탭의 막대는 기록을 바꿔 리뷰 탭을 엶', async () => {
            mockFiltered()
            const { events, getLocation } = renderArtist('필터 둘', { route: `/artists/${encodeURIComponent('필터 둘')}?id=123&tab=reviews&rating=3` })

            expect(await screen.findByRole('button', { name: '3점 필터 해제' })).toBeInTheDocument()
            expect(getCalls('/reviews').map(([url]) => url).filter((url) => url.includes('sort=recent')))
                .toEqual([`/api/artists/${encodeURIComponent('필터 둘')}/reviews?artistId=123&hasText=true&sort=recent&rating=3`])

            await events.click(screen.getByRole('tab', { name: '앨범' }))
            expect(getLocation().search).toBe('?id=123&tab=albums')
            await events.click(await sideBar('4점 4명'))
            expect(getLocation().search).toBe('?id=123&tab=reviews&rating=4')
            await events.click(screen.getByRole('button', { name: '4점 필터 해제' }))
            expect(getLocation().search).toBe('?id=123&tab=reviews')

            // 바로 들어온 화면이라 앱 안에 돌아갈 곳이 없으면 음악으로
            await events.click(screen.getByRole('button', { name: '음악' }))
            expect(getLocation().pathname).toBe('/songs')
        })

        it('글 리뷰가 없어도 막대를 누르면 별점만 남긴 사람이 바로 보임', async () => {
            const person = (id, username) => ({ id, username, avatarPath: null, operator: false, rating: 4, ratedAt: '2026-12-01T10:00:00' })
            mockApi({
                ...FULL,
                '/ratings': { data: { reviewCount: 2, writtenReviewCount: 0, averageRating: 4, distribution, myReview: null } },
                '/reviews': { data: { content: [], last: true } },
                '/raters/rating-only': { data: { lead: person(7, '밤편지'), totalCount: 2, withdrawnCount: 0, content: [person(7, '밤편지'), person(8, 'listener')], page: 0, size: 10, last: true } },
            })
            const { events, getLocation } = renderArtist('필터 셋', { route: `/artists/${encodeURIComponent('필터 셋')}?id=123` })

            await headActions()
            const bar = await sideBar('4점 2명')
            // 홈에서는 쓰지 않으므로 리뷰 탭을 열 때 요청
            expect(getCalls('/raters/rating-only')).toEqual([])
            await events.click(bar)
            expect(getLocation().search).toBe('?id=123&tab=reviews&rating=4')
            expect(await inPanel().findByRole('heading', { name: '별점만 남긴 사람 2' })).toBeInTheDocument()
            expect(getCalls('/raters/rating-only').at(-1)[0])
                .toBe(`/api/artists/${encodeURIComponent('필터 셋')}/raters/rating-only?artistId=123&rating=4&size=10`)
        })
    })
})

describe('ArtistPage 사진 수집 대기', () => {
    const FANART = 'https://assets.fanart.tv/fanart/test-thumb.jpg'
    const photo = { source: 'FANART', url: FANART }
    const profileCalls = () => api.get.mock.calls.filter(([url]) => url.split('?')[0].endsWith('/profile')).length

    // 프로필만 차례대로 다른 응답. 마지막 응답은 계속 반복
    const mockProfiles = (...responses) => {
        mockApi()
        const fallback = api.get.getMockImplementation()
        let index = 0
        api.get.mockImplementation((url) => {
            if (!url.split('?')[0].endsWith('/profile')) return fallback(url)
            const data = responses[Math.min(index, responses.length - 1)]
            index += 1
            return Promise.resolve({ data: { itunesArtistId: 123, ...data } })
        })
    }

    const advance = (ms) => act(async () => {
        await vi.advanceTimersByTimeAsync(ms)
    })

    beforeEach(() => {
        api.get.mockReset()
        vi.useFakeTimers({ shouldAdvanceTime: true })
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('수집 중이면 끝날 때까지 다시 조회하고 먼저 저장된 사진은 바로 보임', async () => {
        mockProfiles(
            { imageStatus: 'PENDING', infoStatus: 'PENDING' },
            { imageStatus: 'PENDING', infoStatus: 'PENDING', image: photo },
            { imageStatus: 'FOUND', infoStatus: 'NONE', image: photo },
        )
        renderArtist('수집 가수 하나', { userEventOptions: { advanceTimers: vi.advanceTimersByTime } })
        await waitFor(() => expect(profileCalls()).toBe(1))

        await advance(1500)
        await waitFor(() => expect(document.querySelector(`img[src="${FANART}"]`)).not.toBeNull())
        expect(profileCalls()).toBe(2)

        await advance(1500)
        await waitFor(() => expect(profileCalls()).toBe(3))
        // 수집이 끝나면 더 묻지 않음
        await advance(10000)
        expect(profileCalls()).toBe(3)
    })

    it('1분 넘게 수집 중이면 다시 조회를 멈춤', async () => {
        mockProfiles({ imageStatus: 'PENDING', infoStatus: 'PENDING' })
        renderArtist('수집 가수 둘', { userEventOptions: { advanceTimers: vi.advanceTimersByTime } })
        await waitFor(() => expect(profileCalls()).toBe(1))

        for (let step = 0; step < 50; step += 1) {
            await advance(1500)
        }

        expect(profileCalls()).toBe(41)
    })

    it('화면을 떠나면 다시 조회하지 않음', async () => {
        mockProfiles({ imageStatus: 'PENDING', infoStatus: 'PENDING' })
        const { unmount } = renderArtist('수집 가수 셋', { userEventOptions: { advanceTimers: vi.advanceTimersByTime } })
        await waitFor(() => expect(profileCalls()).toBe(1))

        unmount()
        await advance(10000)

        expect(profileCalls()).toBe(1)
    })
})

describe('ArtistPage 오류 복구', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    const calls = (suffix) => api.get.mock.calls.filter(([url]) => url.split('?')[0].endsWith(suffix)).length

    it('인기 곡을 불러오지 못하면 다시 시도로 실패한 요청만 다시 보냄', async () => {
        mockApi({ '/123/songs': songsResponse([{ id: 1, title: '대표곡', album: '첫 앨범', itunesTrackId: 501 }]) })
        const fallback = api.get.getMockImplementation()
        let fail = true
        api.get.mockImplementation((url) => {
            if (fail && url.split('?')[0].endsWith('/123/songs')) return Promise.reject(new Error('Network Error'))
            return fallback(url)
        })
        const { events } = renderArtist('복구 가수')

        expect(await screen.findByText('아티스트 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        await waitFor(() => expect(calls('/albums')).toBe(1))
        fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await screen.findByRole('heading', { name: '인기 곡' })).toBeInTheDocument()
        expect(screen.getByText('대표곡')).toBeInTheDocument()
        expect(calls('/123/songs')).toBe(2)
        expect(calls('/profile')).toBe(1)
        expect(calls('/albums')).toBe(1)
    })
})

describe("ArtistPage '모두 보기' 기록과 초점", () => {
    const review = { id: 1, headline: '좋다', comment: '좋다', rating: 4, username: 'a', createdAt: '2026-12-01T00:00:00' }
    let scroll

    beforeEach(() => {
        api.get.mockReset()
        clearScrollPositions()
        scroll = mockPageScroll({ bodyTop: 500 })
        mockApi({ '/reviews': { data: { content: [review], last: true } } })
    })

    afterEach(() => scroll.restore())

    function HistoryButtons() {
        const navigate = useNavigate()
        return (
            <>
                <button type="button" onClick={() => navigate(-1)}>브라우저 뒤로</button>
                <button type="button" onClick={() => navigate(1)}>브라우저 앞으로</button>
            </>
        )
    }

    // 다른 화면(/)에서 들어온 아티스트 첫 화면을 900px까지 내린 상태
    const openAt900 = async (name, user) => {
        const path = `/artists/${encodeURIComponent(name)}`
        const result = renderWithProviders(
            <>
                <ScrollManager />
                <HistoryButtons />
                <Routes>
                    <Route path="/" element={<Link to={path}>아티스트로</Link>} />
                    <Route path="/artists/:artistName" element={<ArtistPage />} />
                </Routes>
            </>,
            { route: '/', user },
        )
        await result.events.click(screen.getByRole('link', { name: '아티스트로' }))
        const more = await screen.findByRole('button', { name: '인기 리뷰 모두 보기' })
        act(() => window.scrollTo(0, 900))
        return { ...result, path, more }
    }
    const moveScroll = (y) => act(() => window.scrollTo(0, y))
    const selected = (name) => screen.findByRole('tab', { name, selected: true })

    it('뒤로 가면 아티스트 첫 화면의 보던 위치와 눌렀던 단추로, 앞으로 가면 다시 그 탭 제목으로', async () => {
        const { events, more, path, getLocation } = await openAt900('기록 하나')

        await events.click(more)
        await selected('리뷰 0')
        await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: '아티스트 리뷰' })).toHaveFocus())
        moveScroll(420)

        await events.click(screen.getByRole('button', { name: '브라우저 뒤로' }))
        await selected('홈')
        expect(getLocation().pathname).toBe(path)
        expect(getLocation().search).toBe('')
        expect(window.scrollY).toBe(900)
        expect(screen.getByRole('button', { name: '인기 리뷰 모두 보기' })).toHaveFocus()

        await events.click(screen.getByRole('button', { name: '브라우저 앞으로' }))
        await selected('리뷰 0')
        expect(window.scrollY).toBe(420)
        expect(screen.getByRole('heading', { level: 2, name: '아티스트 리뷰' })).toHaveFocus()
    })

    it('탭을 직접 고르면 기록을 늘리지 않고 초점은 탭에 남음', async () => {
        const { events, getLocation } = await openAt900('기록 둘')

        await events.click(screen.getByRole('tab', { name: '공연' }))
        expect(await selected('공연')).toHaveFocus()
        await events.click(screen.getByRole('tab', { name: '리뷰 0' }))
        expect(await selected('리뷰 0')).toHaveFocus()

        await events.click(screen.getByRole('button', { name: '브라우저 뒤로' }))
        expect(getLocation().pathname).toBe('/')
    })

    it("'모두 보기'로 들어온 뒤 홈 탭을 고르면 첫 화면이 겹쳐 쌓이지 않고 위치와 초점이 그대로", async () => {
        const { events, more, getLocation } = await openAt900('기록 셋')

        await events.click(more)
        await events.click(await screen.findByRole('tab', { name: '앨범' }))
        moveScroll(420)
        await events.click(screen.getByRole('tab', { name: '홈' }))
        expect(await selected('홈')).toHaveFocus()
        expect(window.scrollY).toBe(420)

        await events.click(screen.getByRole('button', { name: '브라우저 뒤로' }))
        expect(getLocation().pathname).toBe('/')
    })

    it('리뷰 탭에서 평가하러 로그인하면 첫 화면에서 열었다는 표시는 넘기지 않음', async () => {
        const { events, more, getLocation } = await openAt900('기록 넷')

        await events.click(more)
        await selected('리뷰 0')
        await events.click(screen.getByRole('button', { name: '로그인하고 평가하기' }))
        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from).toMatchObject({ search: '?tab=reviews', state: null })
    })
})
