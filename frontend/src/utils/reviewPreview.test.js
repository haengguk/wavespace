import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const song = (id) => ({ key: `SONG:${id}`, url: `/api/music/previews/songs/${id}` })
const previewOf = (id) => ({ status: 200, data: { itunesTrackId: id, title: `곡 ${id}`, artist: '가수', previewUrl: `https://audio.test/${id}.m4a` } })

// 결과 보관·대기열이 모듈 단위라 테스트마다 새로 불러옴
const freshModule = async () => {
    vi.resetModules()
    const { default: api } = await import('../api/axios')
    const preview = await import('./reviewPreview')
    return { api, ...preview }
}

describe('reviewPreview 미리 조회 대기열', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('미리 조회는 동시에 2개까지만 보내고 끝나는 대로 다음 차례를 보냄', async () => {
        const { api, prefetchPreview } = await freshModule()
        const resolvers = []
        api.get.mockImplementation(() => new Promise((resolve) => { resolvers.push(resolve) }))

        const requests = [1, 2, 3, 4].map((id) => prefetchPreview(song(id)))
        expect(api.get).toHaveBeenCalledTimes(2)

        resolvers[0](previewOf(1))
        await expect(requests[0].promise).resolves.toMatchObject({ id: '1' })
        await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(3))
        expect(api.get).toHaveBeenLastCalledWith('/api/music/previews/songs/3')
    })

    it('차례가 오기 전에 취소한 조회는 보내지 않음', async () => {
        const { api, prefetchPreview } = await freshModule()
        const resolvers = []
        api.get.mockImplementation(() => new Promise((resolve) => { resolvers.push(resolve) }))

        prefetchPreview(song(1))
        prefetchPreview(song(2))
        const third = prefetchPreview(song(3))
        prefetchPreview(song(4))
        third.cancel()

        resolvers[0](previewOf(1))
        await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(3))
        expect(api.get).toHaveBeenLastCalledWith('/api/music/previews/songs/4')
    })

    it('사용자가 누른 조회는 대기열을 기다리지 않음', async () => {
        const { api, loadPreview, prefetchPreview } = await freshModule()
        api.get.mockImplementation(() => new Promise(() => {}))

        prefetchPreview(song(1))
        prefetchPreview(song(2))
        prefetchPreview(song(3))
        loadPreview(song(9))

        expect(api.get).toHaveBeenCalledTimes(3)
        expect(api.get).toHaveBeenLastCalledWith('/api/music/previews/songs/9')
    })

    it('결과는 200개까지만 보관하고 가장 먼저 넣은 것부터 버림', async () => {
        const { api, cachedPreview, loadPreview } = await freshModule()
        api.get.mockImplementation((url) => Promise.resolve(previewOf(Number(url.split('/').pop()))))

        for (let id = 1; id <= 201; id += 1) await loadPreview(song(id))

        expect(cachedPreview(song(1))).toBeUndefined()
        expect(cachedPreview(song(2))).toMatchObject({ id: '2' })
        expect(cachedPreview(song(201))).toMatchObject({ id: '201' })
    })
})
