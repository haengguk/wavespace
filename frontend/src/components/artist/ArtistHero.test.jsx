import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ArtistHero from './ArtistHero'
import useArtistMedia from './useArtistMedia'

const FANART_THUMB = 'https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg'
const fanartPhoto = { source: 'FANART', url: FANART_THUMB }
const commonsBanner = {
    source: 'WIKIMEDIA', fileName: 'Live stage.jpg', focusY: 30, author: '이무대', license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
}

// 실제 화면처럼 훅 상태를 머리말에 넘기는 감싸개. 평가 묶음은 어디에 그려졌는지만 표시
function Hero({ profile, loading = false, coverUrl }) {
    const media = useArtistMedia(profile, loading)
    return (
        <ArtistHero
            artistName="Frank Ocean"
            loading={loading}
            media={media}
            coverUrl={coverUrl}
            renderActions={(onImage) => <span data-testid={onImage ? 'actions-on-image' : 'actions-plain'} />}
        />
    )
}

const bannerImage = (container) => container.querySelector('img[srcset]')

describe('ArtistHero', () => {
    it('배경이 있으면 화면 폭 띠 안쪽 아래에 흰 이름과 평가 묶음을 올리고 그 아래쪽에 어두운 막을 깖', () => {
        const { container } = render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} />)

        const banner = bannerImage(container)
        expect(banner).toHaveAttribute('alt', '')
        expect(banner.getAttribute('srcset')).toContain('width=1920 1920w')
        expect(banner.parentElement.className).not.toMatch(/rounded|max-w/)
        // 막 높이는 띠 비율이 아니라 글자 묶음 기준 px로 index.css가 정함
        const scrim = container.querySelector('.mb-banner-scrim')
        expect(scrim.className).toContain('bottom-0')
        expect(scrim.className).not.toMatch(/\bh-/)
        expect(screen.getByRole('heading', { name: 'Frank Ocean' }).className).toContain('text-white')
        expect(screen.getByAltText('Frank Ocean 사진')).toHaveAttribute('src', FANART_THUMB)
        // 1024px 이상은 띠 위, 그보다 좁으면 띠 아래 밝은 바탕
        expect(screen.getByTestId('actions-on-image').parentElement.className).toContain('lg:block')
        expect(screen.getByTestId('actions-plain').parentElement.className).toContain('lg:hidden')
    })

    it('자동으로 고른 배경은 위쪽 20%를, 관리자 지정 배경은 저장한 초점을 기준으로 자름', () => {
        const { container, rerender } = render(<Hero profile={{ banner: commonsBanner }} />)
        expect(bannerImage(container).style.objectPosition).toBe('50% 20%')

        rerender(<Hero profile={{ banner: { ...commonsBanner, source: 'MANUAL', focusY: 65 } }} />)
        expect(bannerImage(container).style.objectPosition).toBe('50% 65%')
    })

    it('머리말에는 출처를 두지 않음', () => {
        render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} />)

        expect(screen.queryByText(/fanart\.tv/)).toBeNull()
        expect(screen.queryByText(/Wikimedia Commons/)).toBeNull()
    })

    it('배경을 불러오지 못하면 밝은 바탕의 기존 머리말로 돌아감', () => {
        const { container } = render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} />)

        fireEvent.error(bannerImage(container))

        expect(bannerImage(container)).toBeNull()
        expect(container.querySelector('.mb-banner-scrim')).toBeNull()
        expect(screen.getByRole('heading', { name: 'Frank Ocean' }).className).toContain('text-mb-text')
        expect(screen.getByTestId('actions-plain')).toBeInTheDocument()
        expect(screen.queryByTestId('actions-on-image')).toBeNull()
    })

    it('불러오는 동안은 배경 띠를 그리지 않고 사진이 실패하면 앨범 커버로 대신', () => {
        const { container, rerender } = render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} loading />)
        expect(bannerImage(container)).toBeNull()

        rerender(<Hero profile={{ image: fanartPhoto }} coverUrl="https://example.test/cover.jpg" />)
        fireEvent.error(screen.getByAltText('Frank Ocean 사진'))

        expect(screen.queryByAltText('Frank Ocean 사진')).toBeNull()
        expect(container.querySelector('img[src="https://example.test/cover.jpg"]')).not.toBeNull()
    })
})
