import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ListenLinks from './ListenLinks'

const link = (name) => screen.getByRole('link', { name })

describe('ListenLinks', () => {
    it('Apple Music 배지와 아티스트·제목으로 찾는 Spotify·YouTube Music 링크를 새 창으로 엶', () => {
        render(<ListenLinks appleMusicUrl="https://music.apple.com/kr/album/1" artist="AC/DC" title="Who Made Who?" />)

        expect(link('Apple Music에서 듣기')).toHaveAttribute('href', 'https://music.apple.com/kr/album/1')
        // 이름에 든 /와 ?가 주소를 끊지 않아야 함
        expect(link(/^Spotify에서 찾기/)).toHaveAttribute('href', 'https://open.spotify.com/search/AC%2FDC%20Who%20Made%20Who%3F')
        expect(link(/^YouTube Music에서 찾기/)).toHaveAttribute('href', 'https://music.youtube.com/search?q=AC%2FDC%20Who%20Made%20Who%3F')
        screen.getAllByRole('link').forEach((item) => {
            expect(item).toHaveAttribute('target', '_blank')
            expect(item).toHaveAttribute('rel', 'noopener noreferrer')
        })
    })

    it('아티스트는 이름만으로 찾고, 스토어에서 내려가 Apple 주소가 없어도 나머지는 보임', () => {
        render(<ListenLinks appleMusicUrl={null} artist="혁오" />)

        expect(screen.queryByRole('link', { name: 'Apple Music에서 듣기' })).toBeNull()
        expect(link(/^Spotify에서 찾기/)).toHaveAttribute('href', `https://open.spotify.com/search/${encodeURIComponent('혁오')}`)
    })

    it('찾을 이름이 없으면 검색 링크를 만들지 않음', () => {
        const { container } = render(<ListenLinks appleMusicUrl={null} artist="" title={undefined} />)
        expect(container).toBeEmptyDOMElement()
    })
})
