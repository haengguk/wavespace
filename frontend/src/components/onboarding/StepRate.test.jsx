import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { setMediaMatches } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import StepRate from './StepRate'
import useMyRatings from './useMyRatings'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const song = (id) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: '가수', album: '앨범', imageUrl: null, releaseYear: 2024, genre: 'Pop' })
const firstPage = { content: [song(1), song(2)], last: false }
const PREVIEWS = '/api/music/previews/songs?ids='
const previewCalls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith(PREVIEWS))

function Step({ genres = [] }) {
    const ratings = useMyRatings(true)
    return (
        <>
            <output aria-label="평가한 곡 수">{ratings.rated.length}</output>
            <StepRate me={{ preferredGenres: genres }} ratings={ratings} />
        </>
    )
}

// missing: 미리듣기가 없는 곡 번호
const answer = ({ pages = [{ ...firstPage, last: true }], search = [], missing = [] } = {}) => api.get.mockImplementation((url) => {
    if (url === '/api/users/me/reviews') return Promise.resolve({ data: [] })
    if (url.startsWith('/api/music/search')) return Promise.resolve({ data: search })
    if (url.startsWith(PREVIEWS)) {
        const ids = url.slice(PREVIEWS.length).split(',').map(Number)
        return Promise.resolve({ data: ids.filter((id) => !missing.includes(id)).map((id) => ({ itunesTrackId: id, previewUrl: `https://audio.test/${id}.m4a` })) })
    }
    return Promise.resolve({ data: pages[Number(new URLSearchParams(url.split('?')[1]).get('page'))] })
})

const playerValue = (over = {}) => ({ playing: false, play: vi.fn(), toggle: vi.fn(), isCurrent: () => false, ...over })
const renderStep = (props, player = playerValue()) => ({
    player,
    ...renderWithProviders(<PlayerContext.Provider value={player}><Step {...props} /></PlayerContext.Provider>),
})

beforeEach(() => {
    api.get.mockReset()
})

describe('StepRate 추천 곡 더 보기', () => {
    it('더 불러오기에 실패하면 단추 아래에 알리고, 다시 눌러 성공하면 안내를 지움', async () => {
        let morePage = Promise.reject(new Error('network'))
        morePage.catch(() => {})
        api.get.mockImplementation((url) => {
            if (url === '/api/users/me/reviews' || url.startsWith(PREVIEWS)) return Promise.resolve({ data: [] })
            if (url.includes('page=0')) return Promise.resolve({ data: firstPage })
            return morePage
        })
        const { events } = renderStep()

        await events.click(await screen.findByRole('button', { name: '더 보기' }))

        expect(await screen.findByText('추천 곡을 더 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.')).toBeInTheDocument()

        morePage = Promise.resolve({ data: { content: [song(3)], last: true } })
        await events.click(screen.getByRole('button', { name: '더 보기' }))

        expect(await screen.findByText('곡 3')).toBeInTheDocument()
        expect(screen.queryByText('추천 곡을 더 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.')).not.toBeInTheDocument()
    })
})

describe('StepRate 별 크기', () => {
    it('카드가 큰 별 다섯 칸보다 좁아지는 폭에서는 별을 줄이되 눌림 폭 24px 이상 유지', async () => {
        answer()
        renderStep()
        const starWidths = () => [...screen.getByRole('radiogroup', { name: '곡 1 별점' }).children].map((star) => star.style.width)

        await screen.findByRole('radiogroup', { name: '곡 1 별점' })
        expect(starWidths()).toEqual(Array(5).fill('32px'))

        act(() => setMediaMatches('(max-width: 367px)', true))
        expect(starWidths()).toEqual(Array(5).fill('27px'))
    })
})

describe('StepRate 별점 저장', () => {
    const starsOf = async (title) => within(await screen.findByRole('radiogroup', { name: `${title} 별점` }))

    beforeEach(() => {
        api.post.mockReset()
        answer()
    })

    it('카드에서 반 별을 누르면 0.5점 단위로 저장하고, 저장하는 동안에도 고른 별 유지', async () => {
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events } = renderStep()
        const stars = await starsOf('곡 1')

        await events.click(stars.getByRole('radio', { name: '3.5점' }))
        expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({ itunesTrackId: 1, rating: 3.5 }))
        expect(stars.getByRole('radio', { name: '3.5점' })).toBeChecked()
        expect(screen.queryByRole('button', { name: '곡 1 평가 지우기' })).toBeNull()

        await act(async () => finish({ data: { id: 9, rating: 3.5 } }))
        expect(await screen.findByRole('button', { name: '곡 1 평가 지우기' })).toBeInTheDocument()
        expect(stars.getByRole('radio', { name: '3.5점' })).toBeChecked()
    })

    it('저장에 실패하면 고른 별을 지우고 알림', async () => {
        api.post.mockRejectedValue(new Error('network'))
        const { events } = renderStep()
        const stars = await starsOf('곡 1')

        await events.click(stars.getByRole('radio', { name: '3.5점' }))

        expect(await screen.findByText('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        await waitFor(() => stars.getAllByRole('radio').forEach((radio) => expect(radio).not.toBeChecked()))
    })

    it('방향키로 고르는 동안에는 저장하지 않고 Enter에서 한 번만 저장', async () => {
        api.post.mockResolvedValue({ data: { id: 9, rating: 1.5 } })
        const { events } = renderStep()
        const stars = await starsOf('곡 1')

        act(() => stars.getByRole('radio', { name: '0.5점' }).focus())
        await events.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
        expect(screen.getByText('1.5점 · Enter로 저장')).toBeInTheDocument()
        expect(api.post).not.toHaveBeenCalled()

        await events.keyboard('{Enter}')
        expect(await screen.findByRole('button', { name: '곡 1 평가 지우기' })).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledTimes(1)
        expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({ rating: 1.5 }))
        expect(screen.queryByText('1.5점 · Enter로 저장')).toBeNull()
    })
})

// 저장 요청이 409면 이미 평가한 곡. 같은 곡이 나라나 음반마다 번호가 달라, 평가는 누른 판(1)이 아니라 다른 판(900)에 있을 수 있음
describe('StepRate 이미 평가한 곡', () => {
    const starsOf = async (title) => within(await screen.findByRole('radiogroup', { name: `${title} 별점` }))
    const ratedCount = () => screen.getByRole('status', { name: '평가한 곡 수' })
    const review = (trackId) => ({ id: 9, rating: 3, headline: '예전 제목', comment: '예전 글', songItunesTrackId: trackId, songTitle: '곡 1', createdAt: '2026-12-01T00:00:00' })

    // loaded: 내 평가 목록 응답, mine: 서버가 찾은 내 평가
    const respond = ({ songs = [song(1), song(2)], loaded, mine, status = { id: null, ratingSongId: 42 } }) => {
        api.get.mockImplementation((url) => {
            if (url === '/api/users/me/reviews') return loaded
            if (url === '/api/songs/itunes/1') return Promise.resolve({ data: status })
            if (url === '/api/songs/42/status') return Promise.resolve({ data: { myReview: mine } })
            if (url.startsWith(PREVIEWS)) return Promise.resolve({ data: [] })
            return Promise.resolve({ data: { content: songs, last: true } })
        })
        api.put.mockImplementation((url, body) => Promise.resolve({ data: { ...mine, ...body } }))
    }

    beforeEach(() => {
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
        api.post.mockRejectedValue({ response: { status: 409, data: { message: '이미 이 곡을 평가했습니다.' } } })
    })

    it('같은 판이면 새로 쓰지 않고 별점만 고치며, 남겨 둔 제목과 글 유지', async () => {
        const failed = Promise.reject(new Error('network'))
        failed.catch(() => {})
        respond({ loaded: failed, mine: review(1), status: { id: 42, ratingSongId: 42 } })
        const { events } = renderStep()

        await events.click((await starsOf('곡 1')).getByRole('radio', { name: '4.5점' }))

        expect(await screen.findByRole('button', { name: '곡 1 평가 지우기' })).toBeInTheDocument()
        expect(api.put).toHaveBeenCalledWith('/api/reviews/9', { rating: 4.5, headline: '예전 제목', comment: '예전 글' })
        expect(screen.queryByText('이미 이 곡을 평가했습니다.')).toBeNull()
        expect(ratedCount()).toHaveTextContent('1')
    })

    it('다른 판에 남긴 평가도 고치고, 한 곡으로 세며 두 판의 별이 함께 바뀜', async () => {
        respond({ songs: [song(1), song(900)], loaded: Promise.resolve({ data: [review(900)] }), mine: review(900) })
        const { events } = renderStep()
        const original = await starsOf('곡 900')
        await waitFor(() => expect(original.getByRole('radio', { name: '3점' })).toBeChecked())

        await events.click((await starsOf('곡 1')).getByRole('radio', { name: '4.5점' }))

        expect(await screen.findByRole('button', { name: '곡 1 평가 지우기' })).toBeInTheDocument()
        expect(api.put).toHaveBeenCalledWith('/api/reviews/9', { rating: 4.5, headline: '예전 제목', comment: '예전 글' })
        expect(original.getByRole('radio', { name: '4.5점' })).toBeChecked()
        expect(ratedCount()).toHaveTextContent('1')

        // 다시 고칠 때는 바로 수정
        await events.click(original.getByRole('radio', { name: '2점' }))
        await waitFor(() => expect(api.put).toHaveBeenLastCalledWith('/api/reviews/9', { rating: 2, headline: '예전 제목', comment: '예전 글' }))
        expect(api.post).toHaveBeenCalledTimes(1)
        expect((await starsOf('곡 1')).getByRole('radio', { name: '2점' })).toBeChecked()

        api.delete.mockResolvedValue({})
        await events.click(screen.getByRole('button', { name: '곡 1 평가 지우기' }))
        await waitFor(() => expect(ratedCount()).toHaveTextContent('0'))
        expect(api.delete).toHaveBeenCalledWith('/api/reviews/9')
        expect(screen.queryByRole('button', { name: '곡 900 평가 지우기' })).toBeNull()
    })

    it('내 평가 목록이 늦게 와도 다른 판에 남긴 같은 평가를 두 번 세지 않음', async () => {
        let arrive
        respond({ loaded: new Promise((resolve) => { arrive = resolve }), mine: review(900) })
        const { events } = renderStep()

        await events.click((await starsOf('곡 1')).getByRole('radio', { name: '4.5점' }))
        expect(await screen.findByRole('button', { name: '곡 1 평가 지우기' })).toBeInTheDocument()
        await act(async () => arrive({ data: [review(900), { ...review(2), id: 10 }] }))

        expect(ratedCount()).toHaveTextContent('2')
        expect((await starsOf('곡 1')).getByRole('radio', { name: '4.5점' })).toBeChecked()
    })

    it('평가 창에서 비워 둔 제목과 글로 예전 글을 지우지 않고, 새로 쓴 글만 바꿈', async () => {
        respond({ loaded: Promise.resolve({ data: [] }), mine: review(900) })
        const { events } = renderStep()

        await events.click(await screen.findByRole('button', { name: '곡 1 평가 남기기' }))
        const dialog = within(await screen.findByRole('dialog'))
        await events.click(dialog.getByRole('radio', { name: '4점' }))
        await events.type(dialog.getByRole('textbox', { name: '리뷰 (선택)' }), '새 글')
        await events.click(dialog.getByRole('button', { name: '저장' }))

        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/9', { rating: 4, headline: '예전 제목', comment: '새 글' }))
    })

    it('서버도 내 평가를 찾지 못하면 저장하지 못한 이유를 그대로 알림', async () => {
        respond({ loaded: Promise.resolve({ data: [] }), mine: null })
        const { events } = renderStep()

        await events.click((await starsOf('곡 1')).getByRole('radio', { name: '4.5점' }))

        expect(await screen.findByText('이미 이 곡을 평가했습니다.')).toBeInTheDocument()
        expect(api.put).not.toHaveBeenCalled()
        expect(ratedCount()).toHaveTextContent('0')
    })
})

describe('StepRate 미리듣기', () => {
    it('재생 단추는 평가 창을 여는 커버 단추 안이 아니라 형제이고, 누르면 들을 수 있는 곡만 이어 재생', async () => {
        answer({ pages: [{ content: [song(1), song(2), song(3)], last: true }], missing: [2] })
        const { events, player } = renderStep()

        const play = await screen.findByRole('button', { name: '곡 3 미리듣기' })
        expect(screen.getByRole('button', { name: '곡 3 평가 남기기' })).not.toContainElement(play)
        // 미리듣기가 없는 곡은 단추를 숨김
        expect(screen.queryByRole('button', { name: '곡 2 미리듣기' })).toBeNull()

        await events.click(play)
        expect(player.play).toHaveBeenCalledWith([expect.objectContaining({ id: '1' }), expect.objectContaining({ id: '3' })], 1)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('재생 중인 곡은 마우스를 올리지 않아도 단추가 보이고 이름이 일시정지로 바뀜', async () => {
        answer()
        renderStep({}, playerValue({ playing: true, isCurrent: (id) => id === '1' }))

        const playing = await screen.findByRole('button', { name: '곡 1 미리듣기 일시정지' })
        expect(playing.parentElement.className).not.toContain('[@media(hover:hover)_and_(pointer:fine)]:opacity-0')
        expect(screen.getByRole('button', { name: '곡 2 미리듣기' }).parentElement.className).toContain('[@media(hover:hover)_and_(pointer:fine)]:opacity-0')
    })

    it('더 보기는 늘어난 곡만 조회해 쌓으므로 앞 곡의 재생 단추가 사라지지 않고 100곡을 넘겨도 나옴', async () => {
        const pageOf = (page) => ({ content: Array.from({ length: 20 }, (_, index) => song(page * 20 + index + 1)), last: page === 5 })
        answer({ pages: [0, 1, 2, 3, 4, 5].map(pageOf) })
        const { events } = renderStep()
        const first = await screen.findByRole('button', { name: '곡 1 미리듣기' })

        for (let page = 1; page <= 5; page += 1) {
            await events.click(screen.getByRole('button', { name: '더 보기' }))
            await screen.findByRole('button', { name: `곡 ${page * 20 + 20} 미리듣기` })
            expect(first).toBeInTheDocument()
        }

        expect(previewCalls()).toHaveLength(6)
        expect(previewCalls()[5]).toBe(`${PREVIEWS}${Array.from({ length: 20 }, (_, index) => 101 + index).join(',')}`)
    }, 20000)

    it('검색 결과는 따로 조회하지 않고 응답에 실린 주소를 씀', async () => {
        answer({ search: [{ trackId: 77, trackName: '찾은 곡', artistName: '가수', releaseDate: '2024-01-01', previewUrl: 'https://audio.test/77.m4a' }] })
        const { events, player } = renderStep()
        await screen.findByRole('button', { name: '곡 1 미리듣기' })

        await events.type(screen.getByRole('searchbox', { name: '곡 검색' }), 'find')
        await events.click(await screen.findByRole('button', { name: '찾은 곡 미리듣기' }))

        expect(player.play).toHaveBeenCalledWith([expect.objectContaining({ id: '77', previewUrl: 'https://audio.test/77.m4a' })], 0)
        expect(previewCalls()).toHaveLength(1)
    })
})

describe('StepRate 안내', () => {
    it('곡이 있을 때만 별을 밀어 고르는 방법을 알림', async () => {
        const guide = '별을 옆으로 밀면 0.5점 단위로 고를 수 있습니다.'
        answer()
        const { events } = renderStep()
        await screen.findByText('곡 1')
        expect(screen.getByText(guide)).toBeInTheDocument()

        await events.type(screen.getByRole('searchbox', { name: '곡 검색' }), 'find')
        await screen.findByText('‘find’ 결과가 없습니다')
        expect(screen.queryByText(guide)).toBeNull()
    })

    it('고른 장르가 있을 때만, 검색하기 전까지 그 장르 곡부터 보인다고 알림', async () => {
        answer()
        const { events } = renderStep({ genres: ['POP'] })
        expect(await screen.findByText('고른 장르의 인기 곡부터 보여 드립니다.')).toBeInTheDocument()

        await events.type(screen.getByRole('searchbox', { name: '곡 검색' }), 'find')
        await waitFor(() => expect(screen.queryByText('고른 장르의 인기 곡부터 보여 드립니다.')).toBeNull())
    })

    it('고른 장르가 없으면 안내 없음', async () => {
        answer()
        renderStep()
        await screen.findByText('곡 1')

        expect(screen.queryByText('고른 장르의 인기 곡부터 보여 드립니다.')).toBeNull()
    })
})
