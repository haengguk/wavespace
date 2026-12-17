import { useState } from 'react'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import ReviewCard from './ReviewCard'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const songReview = (id, trackId) => ({
    id,
    targetType: 'SONG',
    userId: 3,
    username: 'writer',
    rating: 4,
    headline: '좋은 곡',
    comment: '여러 번 들었다',
    likeCount: 0,
    commentCount: 0,
    songItunesTrackId: trackId,
    songTitle: `곡 ${trackId}`,
    songArtist: 'Radiohead',
})

function renderCards(reviews, player) {
    return renderWithProviders(
        <PlayerContext.Provider value={player}>
            {reviews.map((review) => (
                <ReviewCard
                    key={review.id}
                    review={review}
                    showSong
                    songTo={`/songs/${review.songItunesTrackId}`}
                    songTitle={review.songTitle}
                    songArtist={review.songArtist}
                />
            ))}
        </PlayerContext.Provider>,
    )
}

// 재생을 시작하면 그 곡이 현재 곡이 되어 다시 그리는 플레이어
function StatefulPlayer({ play, toggle, children }) {
    const [currentId, setCurrentId] = useState(null)
    const value = {
        current: null,
        playing: currentId !== null,
        play: (queue) => { play(queue); setCurrentId(queue[0].id) },
        toggle,
        isCurrent: (id) => currentId === String(id),
    }
    return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

const idlePlayer = (overrides = {}) => ({
    current: null,
    playing: false,
    play: vi.fn(),
    toggle: vi.fn(),
    isCurrent: () => false,
    ...overrides,
})

describe('ReviewCard', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('작성한 지 일주일이 안 되면 상대 시각, 그 뒤는 날짜로 보이고 정확한 시각을 함께 둠', () => {
        const recent = new Date(Date.now() - 3 * 86_400_000 - 60_000).toISOString()
        renderCards([{ ...songReview(1, 11), createdAt: recent }, { ...songReview(2, 12), createdAt: '2026-01-05T12:00:00' }])

        expect(screen.getByText('3일 전')).toHaveAttribute('dateTime', recent)
        expect(screen.getByText('2026.01.05')).toHaveAttribute('dateTime', '2026-01-05T12:00:00')
    })

    it('카드 빈 곳을 누르면 리뷰 상세로, 안쪽 링크는 각자의 주소로 이동', async () => {
        const { events, getLocation } = renderCards([songReview(10, 501)], idlePlayer())

        await events.click(screen.getByText('여러 번 들었다'))
        expect(getLocation().pathname).toBe('/reviews/10')

        await events.click(screen.getByRole('link', { name: 'Radiohead' }))
        expect(getLocation().pathname).toBe('/artists/Radiohead')
    })

    it('제목과 별점은 리뷰 상세로 가는 링크 하나이고, 제목이 없으면 이름에 목적지를 앞세움', async () => {
        const { events, getLocation } = renderCards([
            { ...songReview(21, 601), createdAt: '2026-01-05T12:00:00' },
            { ...songReview(22, 602), headline: '', rating: 3.5 },
        ], idlePlayer())

        expect(screen.getByRole('link', { name: '리뷰 보기, 5점 만점에 3.5점' })).toHaveAttribute('href', '/reviews/22')
        const titled = screen.getByRole('link', { name: '좋은 곡 5점 만점에 4점' })
        expect(titled).toHaveAttribute('href', '/reviews/21')

        // 작성 시각 다음 Tab이 이 링크, Enter로 이동
        screen.getByText('2026.01.05').closest('a').focus()
        await events.tab()
        expect(titled).toHaveFocus()
        await events.keyboard('{Enter}')
        expect(getLocation().pathname).toBe('/reviews/21')
    })

    it('작성자 줄은 줄을 바꾸지 않고 이름만 줄어들어 작성일이 같은 줄에 남음', () => {
        renderCards([{ ...songReview(23, 603), username: '가나다라마바사아자차카타파하가나다라마바', createdAt: '2026-01-05T12:00:00' }], idlePlayer())

        const date = screen.getByText('2026.01.05').closest('a')
        const name = screen.getByRole('link', { name: '가나다라마바사아자차카타파하가나다라마바' }).parentElement
        expect(date.parentElement).not.toHaveClass('flex-wrap')
        expect(date).toHaveClass('shrink-0')
        expect(name).toHaveClass('min-w-0', 'truncate')
        expect(name.parentElement).toBe(date.parentElement)
        expect(date.closest('article')).toHaveClass('min-w-0')
    })

    it('별점 옆에 숫자를 병기하되 읽는 문구는 별의 이름 하나로만 남기고, 빈 별 외곽선은 3:1 필드 보더 색', () => {
        renderCards([{ ...songReview(13, 502), rating: 3.5 }], idlePlayer())

        const stars = screen.getByRole('img', { name: '5점 만점에 3.5점' })
        const number = stars.nextElementSibling
        expect(number).toHaveTextContent('3.5')
        expect(number).toHaveAttribute('aria-hidden', 'true')
        // 꽉 찬 별 3개·반 별 1개·빈 별 1개 모두 밑에 깔린 빈 별 모양이 외곽선 색을 가짐
        const emptyLayers = stars.querySelectorAll('svg:first-child')
        expect(emptyLayers).toHaveLength(5)
        emptyLayers.forEach((svg) => expect(svg).toHaveClass('text-mb-input-border'))
    })

    it('작성자 프로필은 이름 링크 하나로만 거치고 옆 아바타 링크는 탭 순서와 보조기기에서 빠짐', () => {
        const { container } = renderCards([songReview(10, 501)], idlePlayer())

        const profileLinks = [...container.querySelectorAll('a[href="/users/3"]')]
        expect(profileLinks).toHaveLength(2)
        expect(screen.getAllByRole('link', { name: 'writer' })).toHaveLength(1)
        const avatarLink = profileLinks.find((link) => !link.textContent.trim())
        expect(avatarLink).toHaveAttribute('tabindex', '-1')
        expect(avatarLink).toHaveAttribute('aria-hidden', 'true')
    })

    it('미리듣기 단추는 카드 이동 없이 대표 곡을 재생하고, 재생 중인 곡을 다시 누르면 토글', async () => {
        api.get.mockResolvedValue({
            status: 200,
            data: { itunesTrackId: 501, title: '곡 501', artist: 'Radiohead', imageUrl: 'c.jpg', previewUrl: 'https://p/501.m4a' },
        })
        const play = vi.fn()
        const toggle = vi.fn()
        const { events, getLocation } = renderWithProviders(
            <StatefulPlayer play={play} toggle={toggle}>
                <ReviewCard review={songReview(11, 501)} showSong songTo="/songs/501" songTitle="곡 501" songArtist="Radiohead" />
            </StatefulPlayer>,
        )
        const player = { play, toggle }

        await events.click(screen.getByRole('button', { name: '곡 501 미리듣기' }))

        expect(api.get).toHaveBeenCalledWith('/api/music/previews/songs/501')
        expect(player.play).toHaveBeenCalledWith([expect.objectContaining({ id: '501', previewUrl: 'https://p/501.m4a' })])
        expect(getLocation().pathname).toBe('/')

        await events.click(await screen.findByRole('button', { name: '곡 501 미리듣기 일시정지' }))
        expect(player.toggle).toHaveBeenCalledTimes(1)
        expect(player.play).toHaveBeenCalledTimes(1)
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('미리듣기가 없는 대상은 단추를 비활성으로 바꿈', async () => {
        api.get.mockResolvedValue({ status: 204, data: '' })
        const player = idlePlayer()
        const { events } = renderCards([songReview(12, 777)], player)

        await events.click(screen.getByRole('button', { name: '곡 777 미리듣기' }))

        await waitFor(() => expect(screen.getByRole('button', { name: '곡 777 미리듣기 없음' })).toHaveAttribute('aria-disabled', 'true'))
        expect(player.play).not.toHaveBeenCalled()
    })
})
