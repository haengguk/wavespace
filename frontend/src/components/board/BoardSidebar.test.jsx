import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { resetMediaQueries, setMediaMatches } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import BoardSidebar from './BoardSidebar'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const DESKTOP = '(min-width: 1024px)'

const renderSidebar = () => renderWithProviders(<BoardSidebar sort="latest" onSortChange={() => {}} onWrite={() => {}} />)

describe('BoardSidebar 인기 곡 패널', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: [] })
    })

    afterEach(() => resetMediaQueries())

    it('좁은 화면에서는 숨는 패널이라 인기 곡을 요청하지 않음', () => {
        setMediaMatches(DESKTOP, false)
        renderSidebar()

        expect(api.get).not.toHaveBeenCalled()
    })

    it('넓어지면 그때 인기 곡을 요청', async () => {
        setMediaMatches(DESKTOP, false)
        renderSidebar()

        act(() => setMediaMatches(DESKTOP, true))

        expect(api.get).toHaveBeenCalledWith('/api/board/popular-songs', { params: { size: 5 } })
        expect(await screen.findByRole('link', { name: '회원 둘러보기' })).toBeInTheDocument()
    })
})
