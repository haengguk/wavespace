import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ArtistHero from './ArtistHero'
import useArtistMedia from './useArtistMedia'

const FANART_THUMB = 'https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg'
const fanartPhoto = { source: 'FANART', url: FANART_THUMB }
const commonsBanner = {
    source: 'WIKIMEDIA', fileName: 'Live stage.jpg', focusY: 30, author: '이무대', license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
}

// 실제 화면처럼 훅 상태를 머리말에 넘기는 감싸개. 평가 묶음은 어디에 그려졌는지만 표시
function Hero({ profile, pending }) {
    const media = useArtistMedia(profile)
    return (
        <ArtistHero
            artistName="Frank Ocean"
            media={media}
            pending={pending}
            top={<button type="button">뒤로</button>}
            actions={<span data-testid="actions" />}
        />
    )
}

const bannerImage = (container) => container.querySelector('img[srcset]')

describe('ArtistHero', () => {
    it('배경이 있으면 상단 막대 밑부터 사진을 깔고 어두운 막 위에 뒤로 줄·이름·평가 묶음을 한 벌 올림', () => {
        const { container } = render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} />)

        const head = screen.getByRole('region', { name: 'Frank Ocean 정보' })
        expect(head).toHaveClass('mb-cover-head', 'mb-under-bar')
        expect(head).toHaveAttribute('data-tone', 'dark')
        const banner = bannerImage(container)
        expect(head).toContainElement(banner)
        expect(banner).toHaveAttribute('alt', '')
        expect(banner.getAttribute('srcset')).toContain('width=1920 1920w')
        expect(banner.parentElement.className).not.toMatch(/rounded|max-w/)
        expect(container.querySelector('.mb-banner-scrim')).toHaveClass('inset-0')
        expect(head).toContainElement(screen.getByRole('button', { name: '뒤로' }))
        expect(head).toContainElement(screen.getByRole('heading', { name: 'Frank Ocean' }))
        expect(screen.getByAltText('Frank Ocean 사진')).toHaveAttribute('src', FANART_THUMB)
        expect(screen.getAllByTestId('actions')).toHaveLength(1)
    })

    it('자동으로 고른 배경은 위쪽 8%를, 관리자 지정 배경은 저장한 초점을 기준으로 자름', () => {
        const { container, rerender } = render(<Hero profile={{ banner: commonsBanner }} />)
        expect(bannerImage(container).style.objectPosition).toBe('50% 8%')

        rerender(<Hero profile={{ banner: { ...commonsBanner, source: 'MANUAL', focusY: 65 } }} />)
        expect(bannerImage(container).style.objectPosition).toBe('50% 65%')
    })

    it('머리말에는 출처를 두지 않음', () => {
        render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} />)

        expect(screen.queryByText(/fanart\.tv/)).toBeNull()
        expect(screen.queryByText(/Wikimedia Commons/)).toBeNull()
    })

    it('배경을 불러오지 못하면 곡·앨범 상세와 같은 색 머리로 돌아감', () => {
        const { container } = render(<Hero profile={{ image: fanartPhoto, banner: commonsBanner }} />)

        fireEvent.error(bannerImage(container))

        expect(bannerImage(container)).toBeNull()
        expect(container.querySelector('.mb-banner-scrim')).toBeNull()
        const head = screen.getByRole('region', { name: 'Frank Ocean 정보' })
        expect(head).toHaveClass('mb-cover-head')
        expect(head).not.toHaveClass('mb-under-bar')
        expect(screen.getByTestId('actions')).toBeInTheDocument()
    })

    it('프로필이 오기 전에는 사진·배경 없이 이름만 두고, 사진이 실패해도 앨범 커버로 대신하지 않음', () => {
        const { container, rerender } = render(<Hero profile={null} />)
        expect(bannerImage(container)).toBeNull()
        expect(screen.getByRole('heading', { name: 'Frank Ocean' })).toBeInTheDocument()

        rerender(<Hero profile={{ image: fanartPhoto }} />)
        fireEvent.error(screen.getByAltText('Frank Ocean 사진'))

        expect(container.querySelector('img')).toBeNull()
        expect(screen.getByRole('heading', { name: 'Frank Ocean' })).toBeInTheDocument()
    })

    it('프로필 확인 전에는 사진 자리를 잡고 글과 단추를 가리되, 오래 걸리면 이름부터 보임', () => {
        vi.useFakeTimers()
        const { container, rerender } = render(<Hero profile={null} pending />)
        const text = () => screen.getByRole('heading', { name: 'Frank Ocean', hidden: true }).parentElement
        const circle = () => container.querySelector('.rounded-full')
        const size = circle().className
        expect(text()).toHaveClass('opacity-0')
        expect(screen.getByTestId('actions').parentElement).toHaveAttribute('inert')

        rerender(<Hero profile={{ image: fanartPhoto }} pending={false} />)
        expect(circle()).toBe(screen.getByAltText('Frank Ocean 사진'))
        expect(circle().className).toContain(size)
        expect(text()).not.toHaveClass('opacity-0')
        expect(screen.getByTestId('actions').parentElement).not.toHaveAttribute('inert')

        rerender(<Hero profile={{}} pending={false} />)
        expect(circle()).toBeNull()

        const slow = render(<Hero profile={null} pending />)
        act(() => vi.advanceTimersByTime(800))
        expect(slow.container.querySelector('h1').parentElement).not.toHaveClass('opacity-0')
        vi.useRealTimers()
    })

    it('배경이 없다고 정해지면 사진 머리용 최소 높이를 풀어 내용 높이로 줄이고, 확인 전에는 자리를 잡아 둠', () => {
        const { container, rerender } = render(<Hero profile={null} pending />)
        const reserved = () => container.querySelector('[class*="lg:min-h-[340px]"]')
        expect(reserved()).not.toBeNull()

        rerender(<Hero profile={{}} pending={false} />)
        expect(reserved()).toBeNull()

        rerender(<Hero profile={{ banner: commonsBanner }} pending={false} />)
        expect(reserved()).not.toBeNull()
    })
})
