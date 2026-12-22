import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { saveDigResume } from '../dig/digResume'
import HomeDig from './HomeDig'

const SONGS = [
    { itunesTrackId: 1, title: 'Ditto', artist: 'NewJeans', imageUrl: 'https://example.test/1/100x100bb.jpg' },
    { itunesTrackId: 2, title: 'Gravity', artist: 'DAY6', imageUrl: 'https://example.test/2/100x100bb.jpg' },
    { itunesTrackId: 3, title: 'Nan Chun', artist: 'SE SO NEON', imageUrl: null },
]
const READY = { status: 'READY', weekStart: '2026-12-07', total: 15, remaining: 9, saved: 4, rated: 1, songs: SONGS }
const DONE = { status: 'DONE', weekStart: '2026-12-07', total: 15, remaining: 0, saved: 4, rated: 1, songs: SONGS }
const NONE = { status: 'NONE', weekStart: null, total: null, remaining: null, saved: null, rated: null, songs: null }

const NO_NEXT = { loading: false, songs: [] }
const PICKING = { loading: true, songs: [] }
const PICKED = { loading: false, songs: [11, 12, 13].map((id) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: `https://example.test/${id}/100x100bb.jpg` })) }

const USER = { id: 7, username: 'listener' }
const renderDig = (data, { state = 'ready', compact = false, next = NO_NEXT } = {}) => renderWithProviders(<HomeDig summary={{ state, data }} next={next} compact={compact} />, { user: USER })
const coverIds = (container) => [...container.querySelectorAll('img')].map((image) => image.src.split('/')[3])
const section = (title) => screen.getByRole('heading', { name: title }).closest('section')

describe('HomeDig', () => {
    it('남은 곡이 있으면 남은 수와 다음 곡, 이어서 듣기를 보여 줌', () => {
        renderDig(READY)

        const dig = section('이번 주 디깅')
        expect(within(dig).getByText('15곡 중 9곡이 남았습니다.')).toBeInTheDocument()
        expect(within(dig).getByText('Ditto · NewJeans')).toBeInTheDocument()
        expect(within(dig).getByRole('link', { name: '이어서 듣기' })).toHaveAttribute('href', '/dig/weekly')
    })

    it('아직 한 곡도 판단하지 않았으면 디깅 시작', () => {
        renderDig({ ...READY, remaining: 15 })
        expect(screen.getByRole('link', { name: '디깅 시작' })).toHaveAttribute('href', '/dig/weekly')
    })

    it('모두 들었으면 결과를 적고 내 취향 디깅으로 보냄', () => {
        renderDig(DONE)

        const dig = section('이번 주 디깅을 모두 들었습니다')
        const result = within(dig).getByText('15곡 중 4곡을 담고 1곡을 평가했습니다.')
        const next = within(dig).getByText('내 취향으로 고른 곡을 이어서 들어 보세요.')
        // 들은 결과가 먼저, 다음에 할 일은 단추 바로 위
        expect(result.compareDocumentPosition(next)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(within(dig).queryByText('다음 곡')).toBeNull()
        expect(within(dig).getByRole('link', { name: '내 취향으로 디깅하기' })).toHaveAttribute('href', '/dig')
    })

    it.each([[false], [true]])('모두 들었으면 끝난 이번 주 커버 대신 내 취향 디깅의 앞 세 곡(좁은 화면 %s)', (compact) => {
        const { container } = renderDig(DONE, { compact, next: PICKED })

        // 부채꼴은 뒤 커버부터 그려 맨 앞이 첫 곡
        expect(coverIds(container)).toEqual(['13', '12', '11'])
    })

    it.each([[false], [true]])('내 취향 디깅을 고르는 동안은 끝난 묶음의 커버 대신 빈 칸을 두고 글과 단추는 바로 보임(좁은 화면 %s)', (compact) => {
        const { container } = renderDig(DONE, { compact, next: PICKING })

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('div[aria-hidden="true"], span[aria-hidden="true"]')).toBeEmptyDOMElement()
        expect(screen.getByRole('link', { name: /내 취향으로 디깅하기/ })).toHaveAttribute('href', '/dig')
    })

    it.each([[false], [true]])('내 취향으로 고를 곡이 없으면 커버 없이 글과 단추만(좁은 화면 %s)', (compact) => {
        const { container } = renderDig(DONE, { compact })

        expect(container.querySelector('img')).toBeNull()
        expect(screen.getByRole('link', { name: /내 취향으로 디깅하기/ })).toHaveAttribute('href', '/dig')
    })

    it('모두 들었는데 담거나 평가한 곡이 없으면 결과 줄은 생략', () => {
        renderDig({ ...DONE, saved: 0, rated: 0 })
        expect(screen.queryByText(/15곡 중/)).toBeNull()
        expect(screen.getByText('내 취향으로 고른 곡을 이어서 들어 보세요.')).toBeInTheDocument()
    })

    it.each([
        ['다 들은', DONE, false, '하던 디깅이 2곡 남았습니다.'],
        ['묶음이 없는', NONE, false, '하던 디깅이 2곡 남았습니다.'],
        ['다 들은', DONE, true, '2곡이 남았습니다.'],
        ['묶음이 없는', NONE, true, '2곡이 남았습니다.'],
    ])('%s 주에 하다 만 디깅이 있으면 남은 곡 수와 이어서 듣기', (_, data, compact, line) => {
        const cards = SONGS.map((song) => ({ song }))
        saveDigResume(USER.id, { seed: 'artist:9', genre: '', familiarity: '', session: { cards }, index: 1, judgments: [] })

        renderDig(data, { compact })

        expect(screen.getByText(line)).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /이어서 듣기/ })).toHaveAttribute('href', '/dig')
    })

    it.each([
        ['묶음이 없으면', NONE, 'ready'],
        ['요약을 읽지 못하면', null, 'error'],
    ])('%s 고정 안내를 보여 줌', (_, data, state) => {
        renderDig(data, { state })

        const dig = section('디깅')
        expect(within(dig).getByText('모르는 곡을 30초씩 듣고 넘기거나 담아 보세요.')).toBeInTheDocument()
        expect(within(dig).getByRole('link', { name: '디깅 시작' })).toHaveAttribute('href', '/dig')
    })

    it('좁은 화면은 다음 곡, 남은 수, 진행 막대를 담은 카드 전체가 링크 하나', () => {
        const { container } = renderDig(READY, { compact: true })

        const link = within(section('이번 주 디깅')).getByRole('link')
        expect(link).toHaveAttribute('href', '/dig/weekly')
        expect(link).toHaveTextContent('Ditto · NewJeans')
        expect(link).toHaveTextContent('이번 주 디깅 · 9곡 남음')
        expect(link).toHaveTextContent('이어서 듣기')
        expect(container.querySelector('[style*="width: 40%"]')).not.toBeNull()
        // 커버 세 장 부채꼴. 주소가 없는 한 장은 기본 그림
        expect(container.querySelectorAll('img')).toHaveLength(2)
    })

    it('좁은 화면은 읽는 동안 받은 뒤와 같은 높이로 자리를 잡아 아래가 밀리지 않음', () => {
        const loading = renderDig(null, { state: 'loading', compact: true })
        expect(loading.container.querySelector('[aria-busy="true"]')).toHaveClass('h-[104px]')
        loading.unmount()
        renderDig(READY, { compact: true })
        expect(screen.getByRole('link')).toHaveClass('min-h-[104px]')
    })

    it.each([
        ['다 들은', DONE, '이번 주는 모두 들었습니다. 이어서 들어 보세요.', '내 취향으로 디깅하기', '/dig'],
        ['묶음이 없는', NONE, '모르는 곡을 30초씩 들어 보세요', '디깅 시작', '/dig'],
    ])('좁은 화면의 %s 상태', (_, data, text, action, to) => {
        renderDig(data, { compact: true })

        const link = screen.getByRole('link')
        expect(link).toHaveTextContent(text)
        expect(link).toHaveTextContent(action)
        expect(link).toHaveAttribute('href', to)
    })

    it('요약에 곡이 없는 옛 응답이어도 남은 수는 보여 줌', () => {
        renderDig({ ...READY, songs: undefined })
        expect(screen.getByText('15곡 중 9곡이 남았습니다.')).toBeInTheDocument()
    })
})
