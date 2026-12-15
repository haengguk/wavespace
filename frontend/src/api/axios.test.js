import axios, { AxiosError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_EXPIRED_EVENT, EMAIL_UNVERIFIED_EVENT } from '../utils/authChannel'
import { expectsSession } from '../utils/sessionHint'
import { clearAccessToken, getAccessToken, setAccessToken } from '../utils/tokenStore'
import api, { bootstrapSession } from './axios'

vi.mock('../utils/sessionHint', () => ({ expectsSession: vi.fn() }))

const HOUR = 3600
const REFRESH = '/api/auth/refresh'

// 실제 네트워크 대신 요청을 기록하고 정해 둔 응답을 돌려주는 어댑터
function fakeServer(handler) {
    const calls = []
    api.defaults.adapter = async (config) => {
        const call = {
            method: config.method,
            url: config.url,
            auth: config.headers?.Authorization,
            credentials: Boolean(config.withCredentials),
        }
        calls.push(call)
        const { status = 200, data = null } = (await handler(call, calls)) ?? {}
        const response = { data, status, statusText: String(status), headers: {}, config }
        if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response)
        return response
    }
    return calls
}

const refreshCalls = (calls) => calls.filter((call) => call.url === REFRESH)

describe('api 인증 인터셉터', () => {
    const originalAdapter = api.defaults.adapter

    beforeEach(() => {
        setAccessToken('old', HOUR)
    })

    afterEach(() => {
        api.defaults.adapter = originalAdapter
        clearAccessToken()
    })

    it('401이면 토큰을 갱신하고 새 토큰으로 한 번만 다시 보냄', async () => {
        const calls = fakeServer((call) => {
            if (call.url === REFRESH) return { data: { accessToken: 'new', expiresIn: HOUR } }
            return call.auth === 'Bearer new' ? { data: { ok: true } } : { status: 401 }
        })

        const response = await api.get('/api/users/me')

        expect(response.data).toEqual({ ok: true })
        expect(calls.map((call) => `${call.method} ${call.url} ${call.auth ?? ''}`.trim())).toEqual([
            'get /api/users/me Bearer old',
            `post ${REFRESH}`,
            'get /api/users/me Bearer new',
        ])
        expect(getAccessToken()).toBe('new')
    })

    it('여러 요청이 동시에 401이어도 갱신 요청은 하나', async () => {
        let releaseRefresh
        const refreshed = new Promise((resolve) => { releaseRefresh = resolve })
        const calls = fakeServer(async (call) => {
            if (call.url === REFRESH) {
                await refreshed
                return { data: { accessToken: 'new', expiresIn: HOUR } }
            }
            return call.auth === 'Bearer new' ? { data: call.url } : { status: 401 }
        })

        const pending = Promise.all([api.get('/api/feed'), api.get('/api/notifications'), api.get('/api/users/me')])
        await vi.waitFor(() => expect(refreshCalls(calls)).toHaveLength(1))
        releaseRefresh()
        const responses = await pending

        expect(responses.map((response) => response.data)).toEqual(['/api/feed', '/api/notifications', '/api/users/me'])
        expect(refreshCalls(calls)).toHaveLength(1)
    })

    it('갱신까지 401이면 세션 만료를 알리고 원래 오류로 끝냄', async () => {
        const expired = vi.fn()
        window.addEventListener(AUTH_EXPIRED_EVENT, expired)
        const calls = fakeServer(() => ({ status: 401 }))

        await expect(api.get('/api/users/me')).rejects.toMatchObject({ response: { status: 401 } })

        expect(refreshCalls(calls)).toHaveLength(1)
        expect(getAccessToken()).toBeNull()
        expect(expired).toHaveBeenCalledTimes(1)
        window.removeEventListener(AUTH_EXPIRED_EVENT, expired)
    })

    it('인증 경로의 401은 갱신하지 않고 그대로 돌려줌', async () => {
        const calls = fakeServer(() => ({ status: 401 }))

        await expect(api.post('/api/auth/login', { username: 'a', password: 'b' })).rejects.toMatchObject({ response: { status: 401 } })

        expect(calls).toHaveLength(1)
        expect(calls[0].auth).toBeUndefined()
        expect(getAccessToken()).toBe('old')
    })

    it('소셜 연결 티켓 발급은 토큰과 함께 쿠키를 받을 수 있게 보냄', async () => {
        const calls = fakeServer(() => ({ status: 204 }))

        await api.post('/api/users/me/identities/link-ticket')
        await api.get('/api/users/me')

        expect(calls[0]).toMatchObject({ url: '/api/users/me/identities/link-ticket', auth: 'Bearer old', credentials: true })
        expect(calls[1]).toMatchObject({ url: '/api/users/me', credentials: false })
    })

    it('소셜 재인증 티켓 발급도 쿠키를 받을 수 있게 보냄', async () => {
        const calls = fakeServer(() => ({ status: 204 }))

        await api.post('/api/users/me/reauth')

        expect(calls[0]).toMatchObject({ url: '/api/users/me/reauth', auth: 'Bearer old', credentials: true })
    })

    it('이메일 인증 전이라 막히면 사용자 정보를 다시 읽도록 알리고 토큰은 그대로 둠', async () => {
        fakeServer(() => ({ status: 403, data: { code: 'EMAIL_NOT_VERIFIED' } }))
        const unverified = vi.fn()
        window.addEventListener(EMAIL_UNVERIFIED_EVENT, unverified)

        await expect(api.post('/api/reviews', {})).rejects.toMatchObject({ response: { status: 403 } })

        expect(unverified).toHaveBeenCalledTimes(1)
        expect(getAccessToken()).toBe('old')
        window.removeEventListener(EMAIL_UNVERIFIED_EVENT, unverified)
    })
})

describe('시작할 때 세션을 확인하는 동안의 조회', () => {
    const originalAdapter = api.defaults.adapter
    const SONG = '/api/songs/itunes/1'
    let answerRefresh

    // 갱신 응답은 answerRefresh를 부를 때 도착. 곡 조회는 토큰이 있을 때만 내 좋아요가 참
    const server = (refresh, song = (call) => ({ data: { liked: Boolean(call.auth) } })) => {
        const gate = new Promise((resolve) => { answerRefresh = resolve })
        return fakeServer(async (call) => {
            if (call.url !== REFRESH) return song(call)
            await gate
            return refresh
        })
    }
    const songCalls = (calls) => calls.filter((call) => call.url === SONG)

    beforeEach(() => {
        clearAccessToken()
        expectsSession.mockReturnValue(false)
    })

    afterEach(() => {
        api.defaults.adapter = originalAdapter
        clearAccessToken()
    })

    it('로그인한 적 없는 기기는 조회를 바로 보내고, 응답은 비로그인으로 확인된 뒤 넘김', async () => {
        const calls = server({ status: 401 })
        bootstrapSession().catch(() => {})
        const delivered = vi.fn()
        const request = api.get(SONG).then(delivered)

        await vi.waitFor(() => expect(songCalls(calls)).toHaveLength(1))
        await new Promise((resolve) => { setTimeout(resolve, 20) })
        expect(delivered).not.toHaveBeenCalled()

        answerRefresh()
        await request
        expect(delivered.mock.calls[0][0].data).toEqual({ liked: false })
        expect(songCalls(calls)).toHaveLength(1)
    })

    it('단서가 없는데 세션이 살아 있으면 먼저 받은 비로그인 응답을 버리고 토큰으로 다시 받음', async () => {
        const calls = server({ data: { accessToken: 'restored', expiresIn: HOUR } })
        const session = bootstrapSession()
        const request = api.get(SONG)
        await vi.waitFor(() => expect(songCalls(calls)).toHaveLength(1))

        answerRefresh()
        await session

        expect((await request).data).toEqual({ liked: true })
        expect(songCalls(calls).map((call) => call.auth)).toEqual([undefined, 'Bearer restored'])
    })

    it('먼저 보낸 조회가 실패했어도 세션이 살아 있으면 토큰으로 다시 받음', async () => {
        const calls = server(
            { data: { accessToken: 'restored', expiresIn: HOUR } },
            (call) => (call.auth ? { data: 'ok' } : { status: 401 }),
        )
        bootstrapSession()
        const request = api.get(SONG)
        await vi.waitFor(() => expect(songCalls(calls)).toHaveLength(1))

        answerRefresh()

        expect((await request).data).toBe('ok')
        expect(refreshCalls(calls)).toHaveLength(1)
    })

    it('응답을 붙잡아 둔 사이 취소한 조회는 취소로 끝남', async () => {
        const calls = server({ status: 401 })
        bootstrapSession().catch(() => {})
        const controller = new AbortController()
        const request = api.get(SONG, { signal: controller.signal })
        const failure = request.catch((error) => error)
        await vi.waitFor(() => expect(songCalls(calls)).toHaveLength(1))

        controller.abort()
        answerRefresh()

        expect(axios.isCancel(await failure)).toBe(true)
        expect(songCalls(calls)).toHaveLength(1)
    })

    it('로그인 단서가 있는 기기의 조회와 모든 변경 요청은 세션 확인을 기다려 토큰과 함께 한 번만 보냄', async () => {
        const calls = server({ data: { accessToken: 'restored', expiresIn: HOUR } })
        bootstrapSession()
        const write = api.post('/api/board', {})
        expectsSession.mockReturnValue(true)
        const request = api.get(SONG)
        await new Promise((resolve) => { setTimeout(resolve, 20) })
        expect(calls.map((call) => call.url)).toEqual([REFRESH])

        answerRefresh()
        await Promise.all([write, request])

        expect(songCalls(calls).map((call) => call.auth)).toEqual(['Bearer restored'])
        expect(calls.filter((call) => call.url === '/api/board').map((call) => call.auth)).toEqual(['Bearer restored'])
    })
})
