import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { withOgMeta } from '../../functions/_lib/handler.js'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

function pageResponse() {
  return new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } })
}

function context(path, env = { OG_API_BASE: 'https://api.example.com' }) {
  const calls = { next: 0, nextRequest: null }
  return {
    calls,
    request: new Request(`https://example.com${path}`, { headers: { 'If-None-Match': '"abc"' } }),
    env,
    next: async (request) => {
      calls.next += 1
      calls.nextRequest = request ?? null
      return pageResponse()
    },
  }
}

// 이 환경에는 HTMLRewriter가 없으므로 원본을 그대로 돌려주는(fail open) 경로만 확인
describe('withOgMeta fail open', () => {
  it('모르는 경로 모양이면 백엔드를 부르지 않고 원본을 돌려준다', async () => {
    let fetched = 0
    globalThis.fetch = async () => { fetched += 1; return new Response('{}') }
    const ctx = context('/lists/new')

    const response = await withOgMeta(ctx, 'lists')

    assert.equal(ctx.calls.next, 1)
    assert.equal(fetched, 0)
    assert.equal(await response.text(), '<html></html>')
  })

  it('백엔드가 404면 원본 페이지를 그대로 돌려준다', async () => {
    globalThis.fetch = async () => new Response('{"code":"NOT_FOUND"}', { status: 404 })
    const ctx = context('/songs/123')

    const response = await withOgMeta(ctx, 'songs')

    assert.equal(response.status, 200)
    assert.equal(await response.text(), '<html></html>')
  })

  it('OG_API_BASE가 없으면 호출 없이 원본을 돌려준다', async () => {
    let fetched = 0
    globalThis.fetch = async () => { fetched += 1; return new Response('{}') }

    const response = await withOgMeta(context('/songs/123', {}), 'songs')

    assert.equal(fetched, 0)
    assert.equal(await response.text(), '<html></html>')
  })

  it('원본 페이지 요청에는 조건부 요청 헤더를 싣지 않는다', async () => {
    globalThis.fetch = async () => new Response('{}', { status: 500 })
    const ctx = context('/songs/123')

    await withOgMeta(ctx, 'songs')

    assert.equal(ctx.calls.nextRequest.headers.get('If-None-Match'), null)
  })
})
