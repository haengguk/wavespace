import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import QuickReviewDialog from './QuickReviewDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))
vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))

const EMPTY = { albums: [], songs: [], error: false, stale: false }
const USER = { id: 1, username: 'me' }

const song = (id, title) => ({ type: 'SONG', itunesId: id, songId: id + 1000, title, artist: '가수', imageUrl: null, releaseYear: 2015 })
const album = (id, title) => ({ ...song(id, title), type: 'ALBUM', songId: null })
const listen = (target, reviewId = null) => ({ id: target.itunesId, listenedOn: '2026-12-10', target, reviewId })
const later = (target) => ({ target, addedAt: '2026-12-10T10:00:00' })

// 주소 앞부분마다 응답. Error를 넣으면 실패
const serve = (routes) => api.get.mockImplementation((url) => {
    const key = Object.keys(routes).find((path) => url.startsWith(path))
    const body = key && routes[key]
    return body && !(body instanceof Error) ? Promise.resolve({ data: body }) : Promise.reject(body ?? new Error(`unexpected ${url}`))
})
const LISTENS = '/api/users/1/listens'
const LATER = '/api/users/1/listen-later'
const POPULAR = '/api/songs/popular'
const requested = () => api.get.mock.calls.map(([url]) => url.split('?')[0])

const open = (props = {}) => renderWithProviders(<QuickReviewDialog onClose={() => {}} {...props} />, { user: USER })

describe('QuickReviewDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
        api.get.mockReset()
        serve({ [LISTENS]: { content: [] }, [LATER]: { content: [] }, [POPULAR]: { content: [] } })
    })

    it('검색이 실패하면 결과 개수 대신 실패를 낭독', async () => {
        useSearchResults.mockReturnValue({ ...EMPTY, error: true })
        const { events } = open()

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('검색하지 못했습니다')).toHaveAttribute('role', 'status')
        expect(screen.queryByText(/앨범 0개/)).toBeNull()
        expect(screen.getByRole('alert')).toHaveTextContent('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })

    it('검색어를 입력하면 공용 지우기 단추가 나오고, 누르면 비우고 입력칸으로 초점 복귀', async () => {
        const { events } = open()
        const input = screen.getByRole('searchbox', { name: '곡, 앨범 검색' })
        expect(screen.queryByRole('button', { name: '입력 지우기' })).toBeNull()

        await events.type(input, 'zzz')
        await events.click(screen.getByRole('button', { name: '입력 지우기' }))

        expect(input).toHaveValue('')
        expect(input).toHaveFocus()
        expect(screen.queryByRole('button', { name: '입력 지우기' })).toBeNull()
    })

    it('맞는 결과가 없으면 없다고 낭독', async () => {
        const { events } = open()

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'zzz')

        expect(screen.getByText('맞는 결과가 없습니다')).toHaveAttribute('role', 'status')
    })
})

describe('QuickReviewDialog 검색 전 목록', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
        api.get.mockReset()
    })

    const rows = async (title) => {
        const group = await screen.findByRole('region', { name: title })
        return within(group).getAllByRole('listitem').map((row) => row.textContent)
    }

    it('최근 들은 것 가운데 평가하지 않은 곡·앨범을 겹치지 않게 다섯 개까지 보이고 다음 묶음은 요청하지 않음', async () => {
        serve({
            [LISTENS]: {
                content: [
                    listen(song(1, '하나')), listen(song(1, '하나')), listen(album(2, '평가한 앨범'), 9),
                    listen(album(3, '셋')), listen(song(4, '넷')), listen(song(5, '다섯')), listen(song(6, '여섯')), listen(song(7, '일곱')),
                ],
            },
        })
        open()

        expect(await rows('최근 들은 곡·앨범')).toEqual(['하나곡 · 가수', '셋앨범 · 가수', '넷곡 · 가수', '다섯곡 · 가수', '여섯곡 · 가수'])
        expect(requested()).toEqual([LISTENS])
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('들은 기록이 모두 평가한 것이면 나중에 듣기에서 아티스트를 빼고 보임', async () => {
        serve({
            [LISTENS]: { content: [listen(song(1, '평가한 곡'), 9)] },
            [LATER]: { content: [later({ ...song(8, '가수'), type: 'ARTIST', songId: null }), later(album(9, '담은 앨범'))] },
        })
        open()

        expect(await rows('나중에 듣기에 담은 곡·앨범')).toEqual(['담은 앨범앨범 · 가수'])
        expect(requested()).toEqual([LISTENS, LATER])
    })

    it('앞 묶음이 실패하거나 비면 조용히 평가하지 않은 인기 곡으로', async () => {
        serve({
            [LISTENS]: new Error('Network Error'),
            [LATER]: { content: [] },
            [POPULAR]: { content: [{ id: 50, itunesTrackId: 500, title: '인기', artist: '가수', imageUrl: null }] },
        })
        open()

        expect(await rows('지금 인기 곡')).toEqual(['인기곡 · 가수'])
        expect(api.get.mock.calls.at(-1)[0]).toContain('excludeReviewed=true')
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('모두 실패하면 골격도 거두고 검색칸만 남김', async () => {
        serve({})
        open()

        await waitFor(() => expect(requested()).toHaveLength(3))
        await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
        expect(screen.queryByRole('listitem')).toBeNull()
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getByRole('searchbox', { name: '곡, 앨범 검색' })).toBeInTheDocument()
    })

    it('입력하면 감추고, 지우거나 평가 창에서 돌아오면 다시 요청하지 않고 되돌림', async () => {
        serve({ [LISTENS]: { content: [listen(song(1, '하나'))] }, '/api/songs/1001/status': { myReview: null, listenCount: 1 } })
        const { events } = open()
        await rows('최근 들은 곡·앨범')

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'zzz')
        expect(screen.queryByRole('region', { name: '최근 들은 곡·앨범' })).toBeNull()
        await events.click(screen.getByRole('button', { name: '입력 지우기' }))
        expect(await rows('최근 들은 곡·앨범')).toHaveLength(1)

        await events.click(screen.getByRole('button', { name: /^하나/ }))
        expect(await screen.findByRole('dialog', { name: '평가 남기기' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: /다른 음악/ }))
        expect(await rows('최근 들은 곡·앨범')).toHaveLength(1)
        expect(requested().filter((url) => url === LISTENS)).toHaveLength(1)
    })

    it('나중에 듣기에 남아 있는 이미 평가한 앨범은 수정으로 엶', async () => {
        serve({
            [LISTENS]: { content: [] },
            [LATER]: { content: [later(album(9, '담은 앨범'))] },
            '/api/albums/9/status': { myReview: { id: 3, rating: 4 }, listenCount: 0 },
        })
        const { events } = open()

        await events.click(await screen.findByRole('button', { name: /^담은 앨범/ }))
        expect(await screen.findByRole('dialog', { name: '평가 수정' })).toHaveTextContent('가수 · 앨범 · 2015')
    })
})
