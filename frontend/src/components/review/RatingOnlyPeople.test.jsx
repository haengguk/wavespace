import { useState } from 'react'
import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { RatingOnlyLine, RatingOnlyList } from './RatingOnlyPeople'
import useRatingOnlyPeople from './useRatingOnlyPeople'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const URL = '/api/songs/42/raters/rating-only'
const person = (id, username = `user-${id}`) => ({ id, username, avatarPath: null, operator: false, rating: 5, ratedAt: '2026-12-01T12:00:00' })
const people = (from, count) => Array.from({ length: count }, (_, index) => person(from + index))
const page = (content, extra = {}) => ({
    data: { lead: content[0] ?? null, totalCount: content.length, withdrawnCount: 0, content, page: 0, size: 10, last: true, ...extra },
})
// 5점 count명 중 written명만 글 있음
const summary = (count, written = 0) => ({ reviewCount: count, writtenReviewCount: written, distribution: [{ rating: 5, count }] })

// 요약은 화면의 상태라 다시 받을 때만 새 객체. next로 바꿀 속성을 넘기면 '바꾸기'를 눌러 다시 그림
const SOME_WRITTEN = summary(3, 1)
const NONE_WRITTEN = summary(3)
function Line({ value = SOME_WRITTEN, rating = 5, waiting, next }) {
    const [props, setProps] = useState({ value, rating, waiting })
    return (
        <>
            {next && <button type="button" onClick={() => setProps((prev) => ({ ...prev, ...next }))}>바꾸기</button>}
            <div data-testid="line"><RatingOnlyLine people={useRatingOnlyPeople(URL, props.value, props.rating)} waiting={props.waiting} /></div>
        </>
    )
}
function List({ value = NONE_WRITTEN }) {
    const [stable] = useState(value)
    return <RatingOnlyList people={useRatingOnlyPeople(URL, stable, 5)} empty={<p>없음</p>} />
}
const line = () => screen.getByTestId('line')

beforeEach(() => {
    api.get.mockReset()
    HTMLDialogElement.prototype.showModal ??= function showModal() { this.open = true }
    HTMLDialogElement.prototype.close ??= function close() { this.open = false; this.dispatchEvent(new Event('close')) }
})

describe('RatingOnlyLine', () => {
    it('두 명부터는 한 사람 이름과 나머지 인원을 보이고, 누르면 모두 보이는 창을 엶', async () => {
        api.get.mockResolvedValue(page([person(8, 'latest'), person(7, '밤편지')], { lead: person(7, '밤편지') }))
        const { events } = renderWithProviders(<Line />, { user: { username: 'latest' } })

        const button = await screen.findByRole('button', { name: '밤편지님 외 1명이 별점만 남겼습니다' })
        expect(api.get).toHaveBeenCalledExactlyOnceWith(`${URL}?rating=5&size=10`, expect.anything())
        await events.click(button)

        const dialog = screen.getByRole('dialog', { name: '별점만 남긴 사람 2' })
        const rows = within(dialog).getAllByRole('listitem')
        expect(rows).toHaveLength(2)
        // 줄의 이름과 달리 목록은 최근 순. 내 줄에는 '나' 표시
        expect(rows[0]).toHaveTextContent('latest나')
        expect(within(rows[0]).getByRole('link', { name: 'latest' })).toHaveAttribute('href', '/profile')
        expect(within(rows[1]).getByRole('link', { name: '밤편지' })).toHaveAttribute('href', '/users/7')
        expect(rows[1]).not.toHaveTextContent('나')
        expect(within(rows[1]).getByRole('img', { name: '5점 만점에 5점' })).toBeInTheDocument()
        expect(within(dialog).queryByRole('button', { name: '더 보기' })).toBeNull()

        await events.click(within(dialog).getByRole('button', { name: '닫기' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('한 명뿐이면 창 없이 그 회원의 프로필로 감', async () => {
        api.get.mockResolvedValue(page([person(7, '밤편지')]))
        renderWithProviders(<Line />)

        expect(await screen.findByRole('link', { name: '밤편지' })).toHaveAttribute('href', '/users/7')
        expect(line()).toHaveTextContent('밤편지님이 별점만 남겼습니다5점')
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('별점을 고르지 않으면 모든 별점의 사람을 받아 각자 준 별점과 함께 보임', async () => {
        api.get.mockResolvedValue(page([person(8, 'latest'), { ...person(7, '밤편지'), rating: 3.5 }]))
        const { events } = renderWithProviders(<Line rating={null} />)

        await events.click(await screen.findByRole('button', { name: 'latest님 외 1명이 별점만 남겼습니다' }))
        expect(api.get).toHaveBeenCalledExactlyOnceWith(`${URL}?size=10`, expect.anything())
        const rows = within(screen.getByRole('dialog', { name: '별점만 남긴 사람 2' })).getAllByRole('listitem')
        expect(within(rows[0]).getByRole('img', { name: '5점 만점에 5점' })).toBeInTheDocument()
        expect(within(rows[1]).getByRole('img', { name: '5점 만점에 3.5점' })).toBeInTheDocument()
    })

    it('탈퇴한 회원만 남았으면 누를 수 없는 인원만', async () => {
        api.get.mockResolvedValue(page([], { totalCount: 2, withdrawnCount: 2 }))
        renderWithProviders(<Line />)

        await waitFor(() => expect(line()).toHaveTextContent(/^2명이 별점만 남겼습니다$/))
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('별점만 남긴 사람이 없으면 줄이 없음', async () => {
        api.get.mockResolvedValue(page([]))
        renderWithProviders(<Line />)
        await waitFor(() => expect(line()).toBeEmptyDOMElement())
    })

    it.each([
        ['모두 글이 있음', { value: summary(3, 3) }],
        ['그 별점을 준 사람이 없음', { rating: 4 }],
        ['평가 요약을 아직 모름', { value: null }],
    ])('%s: 줄도 요청도 없음', (_, props) => {
        renderWithProviders(<Line {...props} />)
        expect(line()).toBeEmptyDOMElement()
        expect(api.get).not.toHaveBeenCalled()
    })

    it('불러오지 못하면 줄만 빠짐', async () => {
        api.get.mockRejectedValue(new Error('network'))
        renderWithProviders(<Line />)
        await waitFor(() => expect(line()).toBeEmptyDOMElement())
    })

    it('글 리뷰를 기다리는 동안은 자리만 지키고 이름은 정해진 뒤에 보임', async () => {
        api.get.mockResolvedValue(page([person(7, '밤편지')]))
        const { events } = renderWithProviders(<Line waiting next={{ waiting: false }} />)
        await act(async () => {})
        expect(line().firstChild).toHaveAttribute('aria-hidden', 'true')
        expect(screen.queryByText('밤편지')).toBeNull()

        await events.click(screen.getByRole('button', { name: '바꾸기' }))
        expect(screen.getByRole('link', { name: '밤편지' })).toBeInTheDocument()
    })

    it('평가 요약을 다시 받으면 줄도 새로 맞추고, 그 사이 이름은 그대로 둠', async () => {
        api.get.mockResolvedValue(page([person(7, '밤편지')]))
        const { events } = renderWithProviders(<Line next={{ value: summary(4, 1) }} />)
        await screen.findByRole('link', { name: '밤편지' })

        let arrive
        api.get.mockReturnValue(new Promise((resolve) => { arrive = resolve }))
        await events.click(screen.getByRole('button', { name: '바꾸기' }))
        expect(screen.getByRole('link', { name: '밤편지' })).toBeInTheDocument()
        await act(async () => arrive(page([person(9, 'new'), person(7, '밤편지')])))
        expect(await screen.findByRole('button', { name: 'new님 외 1명이 별점만 남겼습니다' })).toBeInTheDocument()
    })
})

describe('RatingOnlyList', () => {
    it('글 리뷰가 없으면 창 없이 바로 보이고 더 보기로 이어짐. 탈퇴한 회원 수는 끝에 한 번', async () => {
        const first = people(1, 10)
        api.get
            .mockResolvedValueOnce(page(first, { totalCount: 13, withdrawnCount: 1, last: false }))
            // 앞에 새 사람이 끼어 10번이 두 번 옴
            .mockResolvedValueOnce(page(people(10, 3), { lead: null, totalCount: 13, withdrawnCount: 1, page: 1 }))
        const { events } = renderWithProviders(<List value={summary(13)} />)

        expect(await screen.findByRole('heading', { name: '별점만 남긴 사람 13' })).toBeInTheDocument()
        expect(screen.getAllByRole('listitem')).toHaveLength(10)
        expect(screen.queryByText('탈퇴한 회원 1명')).toBeNull()

        await events.click(screen.getByRole('button', { name: '더 보기' }))
        await waitFor(() => expect(screen.getAllByRole('link', { name: /^user-/ })).toHaveLength(12))
        expect(api.get).toHaveBeenLastCalledWith(`${URL}?rating=5&size=10&page=1`, expect.anything())
        expect(screen.getByText('탈퇴한 회원 1명')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })

    it('더 불러오지 못하면 받은 사람은 두고 다시 시도할 수 있음', async () => {
        api.get
            .mockResolvedValueOnce(page(people(1, 10), { totalCount: 11, last: false }))
            .mockRejectedValueOnce(new Error('network'))
            .mockResolvedValueOnce(page([person(11)], { lead: null, totalCount: 11, page: 1 }))
        const { events } = renderWithProviders(<List value={summary(11)} />)

        await events.click(await screen.findByRole('button', { name: '더 보기' }))
        expect(await screen.findByText('사람을 더 불러오지 못했습니다.')).toBeInTheDocument()
        expect(screen.getAllByRole('listitem')).toHaveLength(10)
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('link', { name: 'user-11' })).toBeInTheDocument()
    })

    it('처음부터 불러오지 못하면 알리고 다시 시도', async () => {
        api.get.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(page([person(7, '밤편지')]))
        const { events } = renderWithProviders(<List />)

        expect(await screen.findByText('별점만 남긴 사람을 불러오지 못했습니다.')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('link', { name: '밤편지' })).toBeInTheDocument()
    })

    it('별점만 남긴 사람도 없으면 빈 안내', async () => {
        api.get.mockResolvedValue(page([]))
        renderWithProviders(<List />)
        expect(await screen.findByText('없음')).toBeInTheDocument()
    })
})
