import { beforeEach, describe, expect, it, vi } from 'vitest'
import useCoverTone from '../../hooks/useCoverTone'
import { renderWithProviders } from '../../test/render'
import { FALLBACK_LIGHT } from '../../utils/coverTone'
import HomeHead from './HomeHead'

vi.mock('../../hooks/useCoverTone', () => ({ default: vi.fn() }))

const USER = { id: 7, username: 'listener', role: 'USER' }
const NEXT = 'https://example.test/next.jpg'
const TOP = 'https://example.test/top.jpg'
const LOADING = { state: 'loading', data: null }
const ready = (status) => ({ state: 'ready', data: { status, total: 12, remaining: 9, saved: 0, rated: 0, songs: [{ itunesTrackId: 1, title: 'Ditto', artist: 'NewJeans', imageUrl: NEXT }] } })
const POPULAR = { state: 'ready', songs: [{ itunesTrackId: 2, imageUrl: TOP }] }
const NO_POPULAR = { state: 'ready', songs: [] }
const TASTE = 'https://example.test/taste.jpg'
const NO_NEXT = { loading: false, songs: [] }
const PICKING = { loading: true, songs: [] }
const PICKED = { loading: false, songs: [{ itunesTrackId: 3, title: 'Gravity', artist: 'DAY6', imageUrl: TASTE }] }

const renderHead = (dig, popular, nextDig = NO_NEXT) => renderWithProviders(<HomeHead user={USER} dig={dig} nextDig={nextDig} popular={popular} compact />)
const lastCover = () => useCoverTone.mock.lastCall[0]

describe('HomeHead 머리 색 출처', () => {
    beforeEach(() => {
        sessionStorage.clear()
        useCoverTone.mockReset()
        useCoverTone.mockReturnValue({ tone: FALLBACK_LIGHT, ready: true })
    })

    it('들을 곡이 남았으면 그 다음 곡, 다 들었으면 내 취향 디깅의 다음 곡, 고를 곡이 없거나 묶음이 없으면 인기 곡 1위', () => {
        renderHead(ready('READY'), POPULAR).unmount()
        expect(lastCover()).toBe(NEXT)

        renderHead(ready('DONE'), POPULAR, PICKED).unmount()
        expect(lastCover()).toBe(TASTE)

        renderHead(ready('DONE'), POPULAR).unmount()
        expect(lastCover()).toBe(TOP)

        renderHead({ state: 'error', data: null }, POPULAR)
        expect(lastCover()).toBe(TOP)
    })

    it('둘 다 없으면 딥 차콜', () => {
        const { container } = renderHead(ready('DONE'), NO_POPULAR)
        expect(container.querySelector('.mb-cover-head').style.getPropertyValue('--mb-cover')).toBe('#18181b')
    })

    it('디깅을 받기 전에는 인기 곡 색으로 먼저 칠하지 않고, 다시 열면 지난번 커버로 시작', () => {
        renderHead(LOADING, POPULAR).unmount()
        expect(lastCover()).toBeNull()

        renderHead(ready('READY'), POPULAR).unmount()
        renderHead(LOADING, { state: 'loading', songs: [] })
        expect(lastCover()).toBe(NEXT)
    })

    it('다 들은 뒤 내 취향 디깅을 고르는 동안에도 인기 곡 색으로 먼저 칠하지 않고 지난번 커버를 유지', () => {
        renderHead(ready('READY'), POPULAR).unmount()

        renderHead(ready('DONE'), POPULAR, PICKING)
        expect(lastCover()).toBe(NEXT)
    })
})
