import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import TasteMatch from './TasteMatch'
import { useTasteMatch } from './useTasteMatch'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const READY = {
    status: 'READY',
    matchPercent: 80,
    overlapCount: 8,
    averageGap: 0.5,
    minOverlap: 5,
    sharedFavorites: [
        { name: '검정치마', itunesArtistId: 456789, image: null },
        { name: 'Radiohead', itunesArtistId: 657515, image: { source: 'FANART', url: 'https://example.test/radiohead.jpg' } },
    ],
}

const paragraph = (text) => (_, element) => element?.tagName === 'P' && element.textContent === text
// 토스트 알림 영역은 늘 함께 그려지므로 구역으로 확인
const cardText = () => screen.queryByRole('region', { name: '취향 일치' })

// 화면 낭독기가 읽는 끝값. 눈에 보이는 숫자는 0에서 오르는 중
const percentText = () => cardText().querySelector('p .sr-only').textContent

function ProfileProbe({ userId }) {
    return <TasteMatch match={useTasteMatch(userId)} />
}

describe('TasteMatch', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('값이 있으면 퍼센트를 근거와 함께 보이고 둘 다 높게 평가한 아티스트를 아티스트 화면으로 잇는다', () => {
        const { container } = renderWithProviders(<TasteMatch match={READY} />)

        expect(screen.getByRole('heading', { level: 2, name: '취향 일치' })).toBeInTheDocument()
        expect(percentText()).toBe('80%')
        expect(screen.getByText('같이 평가한 아티스트 8팀')).toBeInTheDocument()
        expect(screen.queryByText(/별점 차/)).toBeNull()
        expect(screen.getByText('둘 다 높게 평가한 아티스트')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '검정치마' }))
            .toHaveAttribute('href', `/artists/${encodeURIComponent('검정치마')}?id=456789`)
        expect(screen.getByRole('link', { name: 'Radiohead' })).toHaveAttribute('href', '/artists/Radiohead?id=657515')
        // 찾은 사진이 있는 아티스트만 사진, 없으면 첫 글자
        expect([...container.querySelectorAll('img')].map((img) => img.src)).toEqual(['https://example.test/radiohead.jpg'])
        expect(container.querySelector('[data-initial="검"]')).toBeInTheDocument()
    })

    it('숫자와 막대가 0에서 시작해 끝값까지 오르고, 낭독기에는 처음부터 끝값만 들림', () => {
        let now = 0
        let frames = []
        vi.spyOn(performance, 'now').mockImplementation(() => now)
        vi.stubGlobal('requestAnimationFrame', (callback) => frames.push(callback))
        vi.stubGlobal('cancelAnimationFrame', () => {})
        // 관찰기가 없으면 처음부터 화면 안으로 봄
        vi.stubGlobal('IntersectionObserver', undefined)
        const run = (time) => act(() => {
            now = time
            const due = frames
            frames = []
            due.forEach((callback) => callback(time))
        })
        const { container } = renderWithProviders(<TasteMatch match={READY} />)
        const shown = () => container.querySelector('[data-count]').textContent
        const bar = () => container.querySelector('[data-bar]').style.width

        expect(shown()).toBe('0%')
        expect(container.querySelector('p .sr-only')).toHaveTextContent('80%')
        expect(container.querySelector('[data-count]').closest('[aria-hidden="true"]')).not.toBeNull()

        run(500)
        expect(Number.parseInt(shown(), 10)).toBeGreaterThan(0)
        expect(Number.parseInt(shown(), 10)).toBeLessThan(80)
        expect(bar()).toBe(shown())

        run(1100)
        expect(shown()).toBe('80%')
        expect(bar()).toBe('80%')
    })

    it('둘 다 높게 평가한 아티스트가 없으면 그 구역을 뺀다', () => {
        renderWithProviders(<TasteMatch match={{ ...READY, matchPercent: 92, averageGap: 0.2, sharedFavorites: [] }} />)

        expect(percentText()).toBe('92%')
        expect(screen.queryByText('둘 다 높게 평가한 아티스트')).toBeNull()
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('겹침이 모자라면 숫자 없이 몇 팀부터 보이는지만 안내한다', () => {
        renderWithProviders(<TasteMatch match={{
            status: 'NOT_ENOUGH', matchPercent: null, overlapCount: 2, averageGap: null, minOverlap: 5, sharedFavorites: [],
        }} />)

        expect(screen.getByText(paragraph('같이 평가한 아티스트가 2팀입니다. 5팀부터 취향 일치를 보여 드립니다.')))
            .toBeInTheDocument()
        expect(screen.queryByText(/\d+%/)).toBeNull()
    })

    it('겹침이 없거나 아직 값이 없으면 아무것도 그리지 않는다', () => {
        const none = render(<TasteMatch match={{
            status: 'NONE', matchPercent: null, overlapCount: 0, averageGap: null, minOverlap: 5, sharedFavorites: [],
        }} />)
        expect(none.container).toBeEmptyDOMElement()
        none.unmount()

        const loading = render(<TasteMatch match={null} />)
        expect(loading.container).toBeEmptyDOMElement()
    })
})

describe('useTasteMatch', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: READY })
    })

    it('로그인하고 남의 프로필을 볼 때만 요청한다', async () => {
        renderWithProviders(<ProfileProbe userId="2" />, { user: { id: 1, username: 'me' } })

        await waitFor(() => expect(cardText()).not.toBeNull())
        expect(percentText()).toBe('80%')
        expect(api.get).toHaveBeenCalledWith('/api/users/2/taste-match', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    })

    it('비로그인이거나 내 프로필이면 요청하지 않고 카드도 없다', async () => {
        const anonymous = renderWithProviders(<ProfileProbe userId="2" />)
        expect(cardText()).toBeNull()
        anonymous.unmount()
        renderWithProviders(<ProfileProbe userId="1" />, { user: { id: 1, username: 'me' } })

        expect(cardText()).toBeNull()
        expect(api.get).not.toHaveBeenCalled()
    })

    it('조회에 실패하면 오류를 띄우지 않고 카드를 숨긴다', async () => {
        api.get.mockRejectedValue(new Error('network'))
        renderWithProviders(<ProfileProbe userId="2" />, { user: { id: 1, username: 'me' } })

        await waitFor(() => expect(api.get).toHaveBeenCalled())
        expect(cardText()).toBeNull()
        expect(screen.queryByRole('alert')).toBeNull()
    })
})
