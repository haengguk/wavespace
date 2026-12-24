import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { loadMyStatus } from './musicReview'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const respond = (responses) => api.get.mockImplementation((url) => (
    url in responses
        ? Promise.resolve({ data: responses[url] })
        : Promise.reject(Object.assign(new Error('없음'), { response: { status: 404 } }))
))

describe('loadMyStatus', () => {
    beforeEach(() => { api.get.mockReset() })

    it('저장되지 않은 판이면 같은 곡의 다른 판에 남긴 내 평가를 찾아 새로 쓰지 않고 고치게 함', async () => {
        const mine = { id: 9, rating: 4 }
        respond({
            '/api/songs/itunes/1001': { id: null, ratingSongId: 42 },
            '/api/songs/42/status': { myReview: mine },
        })

        expect(await loadMyStatus({ kind: 'song', itunesId: 1001 })).toEqual({ myReview: mine })
    })

    it('어느 판도 저장되지 않은 곡은 상태를 묻지 않고 평가가 없는 것으로 봄', async () => {
        respond({ '/api/songs/itunes/1001': { id: null, ratingSongId: null } })

        expect(await loadMyStatus({ kind: 'song', itunesId: 1001 })).toEqual({ myReview: null })
        expect(api.get).toHaveBeenCalledTimes(1)
    })
})
