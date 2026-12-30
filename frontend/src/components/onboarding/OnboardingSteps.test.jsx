import { useState } from 'react'
import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { FinishStage, FollowStage, GenreStage, RateStage } from './OnboardingStage'
import StepFollow from './StepFollow'
import StepGenres from './StepGenres'
import StepTour from './StepTour'
import { toRatings } from './useMyRatings'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const LABELS = ['K-Pop', 'J-Pop', '팝', '힙합/랩', 'R&B/소울', '록', '얼터너티브/인디', '일렉트로닉/댄스', '재즈', '클래식', 'OST', '포크/어쿠스틱']
const GENRES = LABELS.map((label, index) => ({ code: `G${index}`, label }))
const cover = (id) => `https://img.test/${id}/100x100bb.jpg`
const sources = (container) => [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))

beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset())
})

describe('1단계 장르 타일', () => {
    function Picker({ genres = GENRES, art = {} }) {
        const [picked, setPicked] = useState([])
        return (
            <StepGenres
                genres={genres}
                state="ready"
                picked={picked}
                art={art}
                onToggle={(code) => setPicked((prev) => (prev.includes(code) ? prev.filter((item) => item !== code) : [code, ...prev]))}
                onClear={() => setPicked([])}
            />
        )
    }

    it.each([12, 11])('장르가 %i개여도 타일 폭은 모두 같고, 모자란 마지막 줄은 늘리지 않고 가운데로 모음', (count) => {
        renderWithProviders(<Picker genres={GENRES.slice(0, count)} />)

        const list = screen.getByRole('list', { name: '장르' })
        const tiles = within(list).getAllByRole('listitem')
        expect(tiles).toHaveLength(count)
        expect(list).toHaveClass('flex-wrap', 'justify-center')
        expect(new Set(tiles.map((tile) => tile.className)).size).toBe(1)
        // 1280px부터 네 칸
        expect(tiles[0].className).toContain('xl:w-[calc((100%-36px)/4)]')
        expect(tiles[0].className).not.toContain('col-span')
    })

    it('누를 때마다 켜고 끄며, 타일에는 그 장르 커버 두 장만 얹음', async () => {
        const { container, events } = renderWithProviders(<Picker art={{ G0: { covers: [cover(1), cover(2), cover(3)], lead: cover(3) } }} />)
        const kpop = screen.getByRole('checkbox', { name: 'K-Pop' })
        expect(sources(container)).toEqual([2, 1].map((id) => `https://img.test/${id}/200x200bb.jpg`))

        await events.click(kpop)
        expect(kpop).toHaveAttribute('aria-checked', 'true')
        await events.click(kpop)
        expect(kpop).toHaveAttribute('aria-checked', 'false')
    })

    it('모두 해제는 하나라도 골랐을 때만 보이고, 누르면 초점이 첫 타일로 감', async () => {
        const { events } = renderWithProviders(<Picker />)
        expect(screen.queryByRole('button', { name: '모두 해제' })).toBeNull()

        await events.click(screen.getByRole('checkbox', { name: '록' }))
        await events.click(screen.getByRole('checkbox', { name: '재즈' }))
        await events.click(screen.getByRole('button', { name: '모두 해제' }))

        expect(screen.getAllByRole('checkbox', { checked: false })).toHaveLength(12)
        expect(screen.queryByRole('button', { name: '모두 해제' })).toBeNull()
        expect(screen.getByRole('checkbox', { name: 'K-Pop' })).toHaveFocus()
    })
})

describe('스테이지 미리보기', () => {
    it('고른 장르 칩은 다섯 개까지 보이고 나머지는 개수로 알림', () => {
        const { rerender } = renderWithProviders(<GenreStage covers={[]} labels={LABELS.slice(0, 7)} />)
        const chips = within(screen.getByRole('list', { name: '고른 장르' })).getAllByRole('listitem')
        expect(chips.map((chip) => chip.textContent)).toEqual([...LABELS.slice(0, 5), '+2외 2개'])
        expect(screen.getByText('7개 선택됨')).toHaveAttribute('aria-live', 'polite')

        rerender(<GenreStage covers={[]} labels={[]} />)
        expect(screen.getByText('0개 선택됨')).toBeInTheDocument()
        expect(screen.queryByRole('list', { name: '고른 장르' })).toBeNull()
    })

    it('첫 평가 세 칸은 왼쪽부터 차고, 세 곡부터 총 평가 수를 보이며 최근 세 곡만 남김', () => {
        const song = (id) => ({ trackId: id, title: `곡 ${id}`, imageUrl: cover(id), rating: 4 })
        const { container, rerender } = renderWithProviders(<RateStage rated={[]} />)
        expect(screen.getByText('0 / 3곡 평가됨')).toBeInTheDocument()
        expect(container.querySelectorAll('li')).toHaveLength(3)
        expect(screen.queryAllByRole('listitem')).toHaveLength(0)

        rerender(<RateStage rated={[song(2), song(1)]} />)
        expect(screen.getByText('2 / 3곡 평가됨')).toBeInTheDocument()
        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['별점 4곡 1', '별점 4곡 2'])

        rerender(<RateStage rated={[song(4), song(3), song(2), song(1)]} />)
        expect(screen.getByText('4곡 평가됨')).toBeInTheDocument()
        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['별점 4곡 2', '별점 4곡 3', '별점 4곡 4'])
    })

    it.each([
        [2, '2 / 3곡 평가됨', ['평가한 곡이 많을수록 취향에 맞는 곡을 찾기 쉬워집니다.']],
        [3, '3곡 평가됨', ['디깅할 수 있습니다.', '디깅을 시작할 수 있습니다. 더 평가하면 추천이 넓어집니다.']],
        [4, '4곡 평가됨', ['디깅할 수 있습니다.', '디깅을 시작할 수 있습니다. 더 평가하면 추천이 넓어집니다.']],
        [5, '5곡 평가됨', ['넘어가도 좋습니다.', '충분합니다. 다음으로 넘어가도 좋습니다.']],
        [12, '12곡 평가됨', ['넘어가도 좋습니다.', '충분합니다. 다음으로 넘어가도 좋습니다.']],
    ])('%i곡을 평가하면 안내가 바뀌고 낭독됨', (count, title, guides) => {
        const rated = Array.from({ length: count }, (_, index) => ({ trackId: index + 1, title: `곡 ${index + 1}`, imageUrl: cover(1), rating: 4 }))
        renderWithProviders(<RateStage rated={rated} />)
        const status = screen.getByText(title).parentElement
        expect(status).toHaveAttribute('aria-live', 'polite')
        // 짧은 문장은 좁은 화면, 마지막 문장은 1024px 이상
        expect([...status.lastElementChild.children].map((guide) => guide.textContent)).toEqual(guides)
    })

    it('넓은 화면의 큰 칸은 늘 방금 평가한 곡이고, 앞의 곡은 최근 순으로 뒤에 놓임', () => {
        const song = (id) => ({ trackId: id, title: `곡 ${id}`, imageUrl: cover(id), rating: 4 })
        const { container, rerender } = renderWithProviders(<RateStage rated={[]} />)
        const slots = () => [...container.querySelectorAll('li')].map((slot) => [slot.textContent, slot.style.getPropertyValue('--rank'), slot.hasAttribute('data-lead')])
        expect(slots()).toEqual([['', '0', true], ['', '1', false], ['', '2', false]])

        rerender(<RateStage rated={[song(2), song(1)]} />)
        expect(slots()).toEqual([['별점 4곡 1', '1', false], ['별점 4곡 2', '0', true], ['', '2', false]])
    })

    it('팔로우 전에는 홈 팔로잉 탭을 안내하고, 팔로우하면 얼굴 네 명과 나머지 수를 보임', () => {
        const people = ['가람', '나래', '다온', '라온', '마루'].map((username, id) => ({ id, username, avatarPath: null }))
        const { container, rerender } = renderWithProviders(<FollowStage people={[]} covers={[cover(1), cover(2)]} />)
        expect(screen.getByText(/홈의 ‘팔로잉’ 탭에 모입니다/)).toBeInTheDocument()
        expect(sources(container.querySelector('.mb-cover-arc'))).toEqual([1, 2].map((id) => `https://img.test/${id}/300x300bb.webp`))

        rerender(<FollowStage people={people} covers={[]} />)
        const faces = within(screen.getByRole('list', { name: '팔로우한 사람' })).getAllByRole('listitem')
        expect(faces.map((face) => face.textContent)).toEqual(['가람', '나래', '다온', '라온', '+1외 1명'])
        expect(screen.queryByText(/홈의 ‘팔로잉’ 탭에 모입니다/)).toBeNull()
    })

    it('마무리 요약은 0인 항목을 빼고, 평가가 있을 때만 평균 별점을 보임', () => {
        const { rerender } = renderWithProviders(<FinishStage covers={[]} labels={['팝']} rated={[{ rating: 5 }, { rating: 3.5 }]} followCount={0} />)
        expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['장르', '평가', '평균 별점'])
        expect(screen.getAllByRole('definition').map((value) => value.textContent)).toEqual(['1개', '2곡', '4.3'])

        rerender(<FinishStage covers={[]} labels={[]} rated={[]} followCount={2} />)
        expect(screen.getAllByRole('definition').map((value) => value.textContent)).toEqual(['2명'])
    })

    it('남긴 기록이 없으면 빈 요약 대신 인기 곡 기준으로 시작한다고 알림', () => {
        renderWithProviders(<FinishStage covers={[cover(1)]} labels={[]} rated={[]} followCount={0} />)

        expect(screen.getByText('인기 곡 기준으로 시작합니다.')).toBeInTheDocument()
        expect(screen.queryByRole('term')).toBeNull()
    })
})

describe('내 평가 정리', () => {
    it('곡 평가만 곡마다 한 번, 남기거나 고친 때가 최근인 순으로', () => {
        const review = (id, extra) => ({ id, rating: 4, songItunesTrackId: id, songTitle: `곡 ${id}`, songImageUrl: cover(id), createdAt: `2026-12-0${id}T00:00:00`, updatedAt: null, ...extra })
        const ratings = toRatings([
            review(3),
            review(2),
            review(1, { updatedAt: '2026-12-09T00:00:00' }),
            { id: 9, rating: 5, songItunesTrackId: null, createdAt: '2026-12-10T00:00:00' },
            review(2, { id: 20, createdAt: '2026-12-01T00:00:00' }),
        ])

        expect(ratings.map((song) => [song.trackId, song.reviewId])).toEqual([[1, 1], [3, 3], [2, 2]])
        expect(ratings[0]).toMatchObject({ title: '곡 1', imageUrl: cover(1), rating: 4 })
    })
})

describe('3단계 팔로우', () => {
    const person = (id, extra = {}) => ({ id, username: `회원${id}`, avatarPath: null, bio: '', overlappingGenres: ['팝'], recentSongs: [], matchPercent: null, ...extra })
    const me = { id: 1, username: 'june' }
    const step = (props) => <StepFollow followed={[]} onFollowChange={vi.fn()} onRateMore={vi.fn()} suggestions={{ state: 'ready', data: [] }} {...props} />

    it('추천 여섯 명을 이유와 최근 커버 세 장까지 카드로 보이고, 팔로우한 사람 정보를 함께 알림', async () => {
        api.put.mockResolvedValue({ data: null })
        const songs = [1, 2, 3, 4].map((songId) => ({ songId, title: `곡 ${songId}`, imageUrl: cover(songId) }))
        const people = [person(1, { recentSongs: songs }), ...[2, 3, 4, 5, 6].map((id) => person(id))]
        const onFollowChange = vi.fn()
        const { events } = renderWithProviders(step({ suggestions: { state: 'ready', data: people }, onFollowChange }), { user: me })

        expect(screen.getByRole('list', { name: '추천 회원' }).children).toHaveLength(6)
        expect(screen.getAllByText('겹치는 장르 팝')).toHaveLength(6)
        expect(within(screen.getByRole('list', { name: '회원1님이 최근 평가한 곡' })).getAllByRole('img')).toHaveLength(3)

        await events.click(screen.getByRole('button', { name: '팔로우, 회원3' }))
        expect(onFollowChange).toHaveBeenCalledWith(people[2], true)
        expect(api.put).toHaveBeenCalledWith('/api/users/3/follow')
    })

    it('다시 들어오면 서버가 추천에서 뺀 사람도 맨 앞에 남아 팔로우를 취소할 수 있음', async () => {
        api.delete.mockResolvedValue({ data: null })
        const kept = person(9)
        const onFollowChange = vi.fn()
        const { events } = renderWithProviders(step({ followed: [kept], suggestions: { state: 'ready', data: [1, 2, 3, 4, 5, 6].map((id) => person(id)) }, onFollowChange }), { user: me })

        const cards = screen.getByRole('list', { name: '추천 회원' }).children
        expect(cards).toHaveLength(6)
        expect(cards[0]).toHaveTextContent('회원9')
        await events.click(screen.getByRole('button', { name: '팔로잉, 회원9' }))
        expect(onFollowChange).toHaveBeenCalledWith(kept, false)
    })

    it('추천할 사람이 없으면 사람을 만나는 길과 평가로 돌아가는 단추를 보임', async () => {
        const onRateMore = vi.fn()
        const { events } = renderWithProviders(step({ onRateMore, hasRated: true }), { user: me })

        expect(screen.getByRole('heading', { level: 2, name: '사람은 이렇게 만나게 됩니다' })).toBeInTheDocument()
        expect(screen.getAllByRole('listitem')).toHaveLength(3)
        expect(screen.queryByRole('button', { name: /팔로우,/ })).toBeNull()
        await events.click(screen.getByRole('button', { name: '곡 더 평가하기' }))
        expect(onRateMore).toHaveBeenCalled()
    })

    it('추천을 못 받으면 알리고 다시 시도할 수 있음', async () => {
        const retry = vi.fn()
        const { events } = renderWithProviders(step({ suggestions: { state: 'error', data: null, retry } }), { user: me })

        expect(screen.getByRole('alert')).toHaveTextContent('추천을 불러오지 못했습니다.')
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(retry).toHaveBeenCalled()
    })
})

describe('4단계 둘러보기', () => {
    const popular = Array.from({ length: 16 }, (_, index) => ({ id: index, title: `곡 ${index}`, artist: '가수', imageUrl: cover(index) }))

    it('카드 네 개를 같은 크기로 두고, 디깅 카드는 다른 카드와 겹치지 않는 커버 다섯 장을 펼침', () => {
        const { container } = renderWithProviders(<StepTour popular={popular} onLeave={vi.fn()} />)

        const cards = [...screen.getByRole('list', { name: '둘러볼 곳' }).children]
        expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual(['디깅', '곡 리뷰와 별점', '커뮤니티', '나중에 듣기와 리스트'])
        expect(new Set(cards.map((card) => card.className)).size).toBe(1)
        expect(cards[0].className).not.toMatch(/shadow|ring|border|gradient|col-span/)
        expect(sources(container.querySelector('.mb-cover-arc'))).toEqual([7, 8, 9, 10, 11].map((id) => `https://img.test/${id}/300x300bb.webp`))
        const all = sources(container)
        expect(new Set(all).size).toBe(all.length)
    })

    it('실제 글을 긁어오지 않고, 이동 단추는 온보딩을 마치는 흐름으로 감. 커버를 못 받아도 이름과 단추는 남음', async () => {
        const onLeave = vi.fn()
        const { container, events } = renderWithProviders(<StepTour popular={[]} onLeave={onLeave} />)

        expect(container.querySelector('img')).toBeNull()
        await events.click(screen.getByRole('link', { name: '리스트' }))
        expect(onLeave).toHaveBeenCalledWith('/lists')
        expect(api.get).not.toHaveBeenCalled()
    })
})
