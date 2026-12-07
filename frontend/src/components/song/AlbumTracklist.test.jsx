import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import AlbumTracklist from './AlbumTracklist'

const tracks = (count) => Array.from({ length: count }, (_, index) => ({
    itunesTrackId: 1000 + index,
    trackNumber: index + 1,
    discNumber: 1,
    title: `트랙 ${index + 1}`,
    durationMs: 180000,
    previewUrl: null,
    averageRating: 0,
    reviewCount: 0,
}))

// 가린 행은 바깥 칸에 inert가 붙어 링크·미리듣기 단추가 포커스를 받지 않음
const hidden = (title) => screen.getByText(title).closest('[inert]') !== null

describe('AlbumTracklist 접기', () => {
    beforeEach(() => {
        setReducedMotion(true)
    })

    it('10곡까지는 접지 않음', () => {
        renderWithProviders(<AlbumTracklist tracks={tracks(10)} collapsible />)

        expect(screen.getAllByRole('link')).toHaveLength(10)
        expect(screen.queryByRole('button', { name: /모두 보기/ })).not.toBeInTheDocument()
    })

    it('11곡부터 8곡 뒤는 가리고 펼치면 모두 열리며 단추 문구가 바뀜', async () => {
        const { events } = renderWithProviders(<AlbumTracklist tracks={tracks(11)} collapsible />)

        const toggle = screen.getByRole('button', { name: '11곡 모두 보기' })
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(hidden('트랙 8')).toBe(false)
        expect(hidden('트랙 9')).toBe(true)

        await events.click(toggle)

        const collapse = screen.getByRole('button', { name: '접기' })
        expect(collapse).toHaveAttribute('aria-expanded', 'true')
        expect(hidden('트랙 11')).toBe(false)

        await events.click(collapse)
        expect(screen.getByRole('button', { name: '11곡 모두 보기' })).toHaveAttribute('aria-expanded', 'false')
    })

    it('접기를 쓰지 않는 곳은 곡 수와 관계없이 모두 보임', () => {
        renderWithProviders(<AlbumTracklist tracks={tracks(14)} />)
        expect(screen.queryByRole('button', { name: /모두 보기/ })).not.toBeInTheDocument()
    })
})
