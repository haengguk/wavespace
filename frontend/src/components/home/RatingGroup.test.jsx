import { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { clearListSnapshots } from '../../hooks/useListSnapshot'
import { BELOW_SM } from '../../hooks/useMediaQuery'
import { renderWithProviders } from '../../test/render'
import ActivityStream from './ActivityStream'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('react-youtube', () => ({ default: () => <div data-testid="youtube-embed" /> }))

const NOW = new Date('2026-12-23T22:10:00').getTime()
const idlePlayer = { current: null, playing: false, play: vi.fn(), toggle: vi.fn(), isCurrent: () => false }
const actor = { id: 6, username: '지인', avatarPath: null, operator: false }

const songReview = (id, rest) => ({
    id, targetType: 'SONG', rating: 4.5, headline: null, comment: null, likeCount: 0, commentCount: 0, liked: false,
    song: { itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: null },
    ...rest,
})
const albumReview = (id) => songReview(id, { targetType: 'ALBUM', song: null, itunesCollectionId: id, albumTitle: `앨범 ${id}`, albumArtist: '가수' })
const rated = (id, review = songReview(id)) => ({ activityId: id, review })
const range = (from, count) => Array.from({ length: count }, (_, index) => from - index)

const groupItem = ({ count = 4, targetType = 'SONG', items = range(100, Math.min(count, 6)).map((id) => rated(id)) } = {}) => ({
    activityId: items[0].activityId,
    type: 'REVIEW',
    createdAt: '2026-12-23T22:05:00',
    actor,
    review: items[0].review,
    ratingGroup: { date: '2026-12-23', count, targetType, items },
})
const single = (id, rest) => ({ activityId: id, type: 'REVIEW', createdAt: '2026-12-23T21:00:00', actor, review: songReview(id, rest) })
const PREVIEWS = '/api/music/previews/songs?ids='
const previewCalls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/music/previews'))
// 차례로 정한 응답이 없으면 빈 미리듣기. ids에 있는 곡만 들을 수 있게 함
const answerPreviews = (ids = []) => api.get.mockImplementation((url) => Promise.resolve({
    data: url.startsWith(PREVIEWS)
        ? url.slice(PREVIEWS.length).split(',').map(Number).filter((id) => ids.includes(id)).map((id) => ({ itunesTrackId: id, previewUrl: `https://example.test/${id}.m4a` }))
        : [],
}))
const page = (ids, nextCursor = null) => ({ data: { items: ids.map((id) => single(id)), nextCursor } })

const listOf = (items) => ({ items, hasMore: false })
const stream = (items) => (
    <PlayerContext.Provider value={idlePlayer}>
        <ActivityStream list={listOf(items)} label="전체 활동" />
    </PlayerContext.Provider>
)
const toggle = () => screen.getByRole('button', { name: /님이 평가한/ })
const tile = () => toggle().closest('.mb-tile')
const panel = () => document.getElementById(toggle().getAttribute('aria-controls'))
const titles = () => within(panel()).queryAllByRole('listitem').map((row) => row.querySelector('a')?.textContent).filter(Boolean)

describe('타임라인의 하루 별점 묶음', () => {
    beforeEach(() => {
        vi.setSystemTime(NOW)
        clearListSnapshots()
        api.get.mockReset()
        answerPreviews()
        idlePlayer.play.mockReset()
    })

    afterEach(() => vi.useRealTimers())

    it('가장 최근 평가는 다른 평가와 같은 줄로 보이고, 나머지는 그 아래 한 줄로 접음', () => {
        renderWithProviders(stream([groupItem({ count: 43 })]))

        const row = screen.getByRole('article')
        expect(within(row).getByRole('link', { name: '곡 100' })).toHaveAttribute('href', '/songs/100')
        expect(within(row).getByText('5분 전')).toHaveAttribute('datetime', '2026-12-23T22:05:00')
        expect(toggle().querySelectorAll('.mb-fan-item')).toHaveLength(3)
        expect(toggle()).toHaveAccessibleName('지인 님이 평가한 다른 42곡')
        expect(row.compareDocumentPosition(toggle()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(toggle()).toHaveAttribute('aria-expanded', 'false')
        expect(api.get).not.toHaveBeenCalled()
    })

    it.each([
        ['ALBUM', '지인 님이 평가한 다른 앨범 3장'],
        ['ARTIST', '지인 님이 평가한 다른 아티스트 3명'],
        [null, '지인 님이 평가한 다른 3개'],
    ])('종류가 %s이면 "%s"로 적음', (targetType, text) => {
        renderWithProviders(stream([groupItem({ targetType })]))
        expect(toggle()).toHaveAccessibleName(text)
    })

    it('여섯 개까지는 이미 받은 것만으로 펼치고, 위에 보인 곡은 빼며, 제목은 곡·별점은 리뷰로 이어짐', async () => {
        const items = [rated(100), rated(99, albumReview(99)), rated(98)]
        const { events } = renderWithProviders(stream([groupItem({ count: 3, targetType: null, items })]))

        await events.click(toggle())

        expect(toggle()).toHaveAttribute('aria-expanded', 'true')
        expect(titles()).toEqual(['앨범 99', '곡 98'])
        expect(within(panel()).getByRole('link', { name: '앨범 99' })).toHaveAttribute('href', '/albums/99')
        expect(within(panel()).getAllByRole('link', { name: '리뷰 보기, 5점 만점에 4.5점' })[0]).toHaveAttribute('href', '/reviews/99')
        expect(api.get.mock.calls.filter(([url]) => url.startsWith('/api/feed'))).toHaveLength(0)

        await events.click(toggle())
        expect(panel()).toHaveAttribute('inert')
    })

    it('펼친 목록 맨 아래 화살표로도 접고, 초점은 타일 머리로 옮김', async () => {
        const { events } = renderWithProviders(stream([groupItem({ count: 3 })]))
        const box = tile()
        box.scrollIntoView = vi.fn()

        await events.click(toggle())
        expect(toggle()).toHaveAttribute('aria-expanded', 'true')

        await events.click(within(panel()).getByRole('button', { name: '접기' }))
        expect(toggle()).toHaveAttribute('aria-expanded', 'false')
        expect(toggle()).toHaveFocus()
        // 묶음의 처음이 화면 안에 있으면 화면을 옮기지 않음
        expect(box.scrollIntoView).not.toHaveBeenCalled()
    })

    it('묶음의 처음이 화면 위로 지나간 뒤 접으면 처음으로 돌아감', async () => {
        const { events } = renderWithProviders(stream([groupItem({ count: 3 })]))
        const box = tile()
        box.scrollIntoView = vi.fn()
        await events.click(toggle())

        vi.spyOn(box, 'getBoundingClientRect').mockReturnValue({ top: -900 })
        await events.click(within(panel()).getByRole('button', { name: '접기' }))
        expect(box.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
    })

    it('더 많으면 받은 것을 먼저 보이고 나머지를 이어 받음', async () => {
        let answer
        api.get.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
        const { events } = renderWithProviders(stream([groupItem({ count: 23 })]))

        await events.click(toggle())
        expect(api.get).toHaveBeenCalledWith('/api/feed/ratings?actorId=6&date=2026-12-23', expect.objectContaining({ params: { size: 20 } }))
        expect(titles()).toHaveLength(5)
        // 나머지 자리는 뼈대로 잡아 둠
        expect(within(panel()).getAllByRole('listitem', { hidden: true })).toHaveLength(19)

        answer(page(range(100, 20), 81))
        await waitFor(() => expect(titles()).toHaveLength(19))

        api.get.mockResolvedValueOnce(page(range(80, 3)))
        await events.click(within(panel()).getByRole('button', { name: '평가 더 보기' }))
        await waitFor(() => expect(titles()).toHaveLength(22))
        expect(within(panel()).queryByRole('button', { name: '평가 더 보기' })).toBeNull()
    })

    it('나머지를 받지 못하면 받은 것은 두고 다시 시도하게 함', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        api.get.mockRejectedValueOnce(new Error('network'))
        const { events } = renderWithProviders(stream([groupItem({ count: 8 })]))

        await events.click(toggle())
        expect(await within(panel()).findByText('나머지 평가를 불러오지 못했습니다.')).toBeInTheDocument()
        expect(titles()).toHaveLength(5)

        api.get.mockResolvedValueOnce(page(range(100, 8)))
        await events.click(within(panel()).getByRole('button', { name: '다시 시도' }))
        await waitFor(() => expect(titles()).toHaveLength(7))
    })

    it('새로 평가해 묶음이 맨 위로 옮겨도 펼친 채로 새 목록을 받음', async () => {
        api.get.mockResolvedValueOnce(page(range(100, 7)))
        const written = single(200, { comment: '감상' })
        function Refreshing() {
            const [items, setItems] = useState([written, groupItem({ count: 7 })])
            const moved = groupItem({ count: 8, items: [201, ...range(100, 5)].map((id) => rated(id)) })
            return <>{stream(items)}<button type="button" onClick={() => setItems([moved, written])}>새로 받기</button></>
        }
        const { events } = renderWithProviders(<Refreshing />)
        await events.click(toggle())
        await waitFor(() => expect(titles()).toHaveLength(6))

        // 위에 있던 곡이 타일로 내려오며 미리듣기도 물으므로 주소로 갈라 답함
        api.get.mockImplementation((url) => Promise.resolve(url.startsWith('/api/feed') ? page([201, ...range(100, 7)]) : { data: [] }))
        await events.click(screen.getByRole('button', { name: '새로 받기' }))

        expect(toggle()).toHaveAttribute('aria-expanded', 'true')
        await waitFor(() => expect(titles()).toHaveLength(7))
        expect(within(screen.getAllByRole('article')[0]).getByRole('link', { name: '곡 201' })).toBeInTheDocument()
        expect(titles()[0]).toBe('곡 100')
    })

    it('펼치면 곡의 미리듣기를 한 번에 묶어 묻고, 들을 수 있는 곡만 목록 순서대로 이어 들음', async () => {
        answerPreviews([100, 98, 97])
        const { events } = renderWithProviders(stream([groupItem({ count: 4 })]))
        expect(previewCalls()).toHaveLength(0)

        await events.click(toggle())
        const button = await within(panel()).findByRole('button', { name: '곡 98 미리듣기' })
        expect(previewCalls()).toEqual([`${PREVIEWS}99,98,97`])
        expect(within(panel()).queryByRole('button', { name: '곡 99 미리듣기' })).toBeNull()
        // 줄 전체를 덮는 제목 링크 안에 넣으면 누를 때 곡 화면으로 넘어감
        expect(button.closest('a')).toBeNull()

        await events.click(button)
        const [queue, index] = idlePlayer.play.mock.lastCall
        expect(queue.map((track) => track.id)).toEqual(['98', '97'])
        expect(index).toBe(0)
    })

    it('나머지를 받는 동안은 묻지 않고, 더 받으면 늘어난 곡만 물음', async () => {
        let answer
        answerPreviews(range(100, 23))
        api.get.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
        const { events } = renderWithProviders(stream([groupItem({ count: 23 })]))

        await events.click(toggle())
        expect(previewCalls()).toHaveLength(0)

        answer(page(range(100, 20), 81))
        await within(panel()).findByRole('button', { name: '곡 81 미리듣기' })
        api.get.mockResolvedValueOnce(page(range(80, 3)))
        await events.click(within(panel()).getByRole('button', { name: '평가 더 보기' }))
        await within(panel()).findByRole('button', { name: '곡 78 미리듣기' })

        expect(previewCalls()).toEqual([`${PREVIEWS}${range(99, 19)}`, `${PREVIEWS}80,79,78`])
        expect(within(panel()).getByRole('button', { name: '곡 99 미리듣기' })).toBeInTheDocument()
    })

    it('앨범은 누를 때 첫 수록곡을 찾아 그 곡만 들려줌', async () => {
        const items = [rated(100), rated(99, albumReview(99)), rated(98)]
        const { events } = renderWithProviders(stream([groupItem({ count: 3, targetType: null, items })]))
        await events.click(toggle())
        await waitFor(() => expect(previewCalls()).toEqual([`${PREVIEWS}98`]))

        api.get.mockResolvedValue({ status: 200, data: { itunesTrackId: 7, title: '첫 곡', artist: '가수', previewUrl: 'https://example.test/7.m4a' } })
        await events.click(within(panel()).getByRole('button', { name: '앨범 99 미리듣기' }))
        await waitFor(() => expect(idlePlayer.play).toHaveBeenCalled())
        expect(previewCalls().at(-1)).toBe('/api/music/previews/albums/99')
        expect(idlePlayer.play.mock.lastCall[0].map((track) => track.id)).toEqual(['7'])
    })

    it.each([
        ['좁은 화면은 커버 위', true],
        ['넓은 화면은 별점 뒤', false],
    ])('재생 단추는 %s', async (_, narrow) => {
        const matchMedia = window.matchMedia
        window.matchMedia = (query) => ({ ...matchMedia(query), matches: query === BELOW_SM && narrow, addEventListener: vi.fn(), removeEventListener: vi.fn() })
        try {
            answerPreviews([99])
            const { events } = renderWithProviders(stream([groupItem({ count: 3 })]))
            await events.click(toggle())
            const button = await within(panel()).findByRole('button', { name: '곡 99 미리듣기' })
            const rating = within(button.closest('li')).getByRole('link', { name: /리뷰 보기/ })
            expect(Boolean(rating.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_PRECEDING)).toBe(narrow)
        } finally {
            window.matchMedia = matchMedia
        }
    })

    it('같은 묶음이 두 번 와도 한 줄만 그리고, 글이 있는 리뷰는 원래 모습 그대로', () => {
        renderWithProviders(stream([groupItem({ count: 5 }), single(50, { headline: '한 줄 평' }), groupItem({ count: 4 })]))

        const rows = screen.getAllByRole('article')
        expect(rows).toHaveLength(2)
        expect(within(rows[1]).getByRole('link', { name: '한 줄 평' })).toHaveAttribute('href', '/reviews/50')
    })

    it('펼친 곡을 열어 보고 뒤로 돌아오면 펼쳐져 있음', async () => {
        function Song() {
            const navigate = useNavigate()
            return <button type="button" onClick={() => navigate(-1)}>뒤로</button>
        }
        const { events } = renderWithProviders(
            <Routes>
                <Route path="/" element={stream([groupItem({ count: 3 })])} />
                <Route path="/songs/:id" element={<Song />} />
            </Routes>,
        )
        await events.click(toggle())
        await events.click(within(panel()).getByRole('link', { name: '곡 99' }))
        await events.click(screen.getByRole('button', { name: '뒤로' }))

        expect(toggle()).toHaveAttribute('aria-expanded', 'true')
        expect(titles()).toEqual(['곡 99', '곡 98'])
    })
})

describe('타임라인 리뷰의 YouTube 영상', () => {
    const URL = 'https://youtu.be/_TOu_1zVCUk'

    it('첫 영상 하나가 본문과 반응 사이에 놓이고, 링크와 영상을 눌러도 리뷰 상세로 가지 않음', async () => {
        const { events, getLocation } = renderWithProviders(stream([single(7, { comment: `이 버전으로 들어야 함\n${URL}\nhttps://youtu.be/dQw4w9WgXcQ` })]))

        const link = screen.getByRole('link', { name: `${URL}(새 창)` })
        const video = screen.getByRole('button', { name: /영상 재생$/ })
        const like = screen.getByRole('button', { name: /좋아요/ })
        expect(video.querySelector('img')).toHaveAttribute('src', 'https://i.ytimg.com/vi/_TOu_1zVCUk/hqdefault.jpg')
        expect(link.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(video.compareDocumentPosition(like) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

        await events.click(link)
        await events.click(video)
        expect(await screen.findByTestId('youtube-embed')).toBeInTheDocument()
        expect(getLocation().pathname).toBe('/')
    })

    it('YouTube가 아닌 주소와 주소 없는 리뷰에는 영상 자리를 두지 않음', () => {
        renderWithProviders(stream([single(7, { comment: 'https://example.com 참고' }), single(8, { comment: '좋은 곡' })]))
        expect(screen.getByRole('link', { name: 'https://example.com(새 창)' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /영상 재생/ })).toBeNull()
    })
})
