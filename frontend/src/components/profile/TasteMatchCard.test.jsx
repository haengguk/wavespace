import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import TasteMatchCard from './TasteMatchCard'
import { useTasteMatch } from './useTasteMatch'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const READY = {
    status: 'READY',
    matchPercent: 80,
    overlapCount: 8,
    averageGap: 0.5,
    minOverlap: 5,
    sharedFavorites: [
        { name: '검정치마', itunesArtistId: 456789 },
        { name: 'Radiohead', itunesArtistId: 657515 },
    ],
}

const paragraph = (text) => (_, element) => element?.tagName === 'P' && element.textContent === text
// 토스트 알림 영역은 늘 함께 그려지므로 카드 문구로 확인
const cardText = () => screen.queryByText(/취향 일치|같이 평가한/)

function ProfileProbe({ userId }) {
    return <TasteMatchCard match={useTasteMatch(userId)} />
}

describe('TasteMatchCard', () => {
    it('값이 있으면 퍼센트를 근거와 함께 보이고 둘 다 높게 평가한 아티스트를 아티스트 화면으로 잇는다', () => {
        renderWithProviders(<TasteMatchCard match={READY} />)

        expect(screen.getByText('취향 일치 80%')).toBeInTheDocument()
        expect(screen.getByText('같이 평가한 아티스트 8팀')).toBeInTheDocument()
        expect(screen.getByText('별점 차 평균 0.5점')).toBeInTheDocument()
        expect(screen.getByText('둘 다 높게 평가한 아티스트')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '검정치마' }))
            .toHaveAttribute('href', `/artists/${encodeURIComponent('검정치마')}?id=456789`)
        expect(screen.getByRole('link', { name: 'Radiohead' })).toHaveAttribute('href', '/artists/Radiohead?id=657515')
    })

    it('별점 차는 소수 첫째 자리까지 보이고 둘 다 높게 평가한 아티스트가 없으면 그 줄을 뺀다', () => {
        renderWithProviders(<TasteMatchCard match={{ ...READY, matchPercent: 92, averageGap: 0.2, sharedFavorites: [] }} />)

        expect(screen.getByText('별점 차 평균 0.2점')).toBeInTheDocument()
        expect(screen.queryByText('둘 다 높게 평가한 아티스트')).toBeNull()
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('겹침이 모자라면 숫자 없이 몇 팀부터 보이는지만 안내한다', () => {
        renderWithProviders(<TasteMatchCard match={{
            status: 'NOT_ENOUGH', matchPercent: null, overlapCount: 2, averageGap: null, minOverlap: 5, sharedFavorites: [],
        }} />)

        expect(screen.getByText(paragraph('같이 평가한 아티스트가 2팀입니다. 5팀부터 취향 일치를 보여 드립니다.')))
            .toBeInTheDocument()
        expect(screen.queryByText(/취향 일치 \d+%/)).toBeNull()
    })

    it('겹침이 없거나 아직 값이 없으면 아무것도 그리지 않는다', () => {
        const none = render(<TasteMatchCard match={{
            status: 'NONE', matchPercent: null, overlapCount: 0, averageGap: null, minOverlap: 5, sharedFavorites: [],
        }} />)
        expect(none.container).toBeEmptyDOMElement()
        none.unmount()

        const loading = render(<TasteMatchCard match={null} />)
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

        expect(await screen.findByText('취향 일치 80%')).toBeInTheDocument()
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
