import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ArtistPhotoCredit from './ArtistPhotoCredit'

const fanartPhoto = { source: 'FANART', url: 'https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg' }
const fanartBanner = { source: 'FANART', url: 'https://assets.fanart.tv/fanart/music/m/artistbackground/b.jpg' }
const commonsBanner = {
    source: 'WIKIMEDIA', fileName: 'Live stage.jpg', author: '이무대', license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
}

describe('ArtistPhotoCredit', () => {
    it('출처가 섞이면 프로필과 배경을 줄로 나눠 링크와 함께 표기', () => {
        render(<ArtistPhotoCredit image={fanartPhoto} banner={commonsBanner} />)

        expect(screen.getByText(/프로필:/)).toHaveTextContent('프로필: fanart.tv')
        expect(screen.getByText(/배경:/)).toHaveTextContent('배경: 이무대 · CC BY 2.0 · Wikimedia Commons')
        expect(screen.getByRole('link', { name: 'CC BY 2.0' }))
            .toHaveAttribute('href', 'https://creativecommons.org/licenses/by/2.0')
        expect(screen.getByRole('link', { name: 'Wikimedia Commons' }))
            .toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Live_stage.jpg')
    })

    it('모두 Fanart.tv면 한 줄', () => {
        render(<ArtistPhotoCredit image={fanartPhoto} banner={fanartBanner} />)

        expect(screen.getByText(/이미지:/)).toHaveTextContent('이미지: fanart.tv')
        expect(screen.getByRole('link', { name: 'fanart.tv' })).toHaveAttribute('href', 'https://fanart.tv')
    })

    it('하나만 보이면 라벨 없이 그 출처만, 보이는 사진이 없으면 아무것도 그리지 않음', () => {
        const { container, rerender } = render(<ArtistPhotoCredit image={null} banner={commonsBanner} />)
        expect(container.textContent).toBe('배경: 이무대 · CC BY 2.0 · Wikimedia Commons')

        rerender(<ArtistPhotoCredit image={null} banner={null} />)
        expect(container).toBeEmptyDOMElement()
    })
})
