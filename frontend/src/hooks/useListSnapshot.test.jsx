import { act, screen, waitFor } from '@testing-library/react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import { useCursorList } from './useCursorList'
import { clearListSnapshots, mergeFresh, rememberChange } from './useListSnapshot'
import { usePagedList } from './usePagedList'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const AT = '2026-12-20T10:00:00'
const post = (id, commentCount = 0) => ({ id, createdAt: AT, commentCount })

function Rows({ items }) {
    return <ul>{items.map((item) => <li key={item.id ?? item.activityId}>{`${(item.review ?? item).id}번 댓글 ${(item.review ?? item).commentCount}`}</li>)}</ul>
}
function Paged() {
    const list = usePagedList('/api/board', 2)
    return (
        <>
            <Rows items={list.items} />
            <Link to="/detail">상세</Link>
            <button type="button" onClick={() => list.mutate((items) => items.slice(1))}>첫 글 빼기</button>
        </>
    )
}
function Cursor() {
    return <><Rows items={useCursorList('/api/feed/all', 2).items} /><Link to="/detail">상세</Link></>
}
function Detail() {
    const navigate = useNavigate()
    return <button type="button" onClick={() => navigate(-1)}>뒤로</button>
}
const open = (list) => renderWithProviders(
    <Routes>
        <Route path="/list" element={list} />
        <Route path="/detail" element={<Detail />} />
    </Routes>,
    { route: '/list' },
)
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent)
const visitDetail = async (events) => {
    await events.click(screen.getByRole('link', { name: '상세' }))
    return () => events.click(screen.getByRole('button', { name: '뒤로' }))
}

function holdGet() {
    let resolve
    api.get.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    return (data) => act(async () => resolve({ data }))
}

describe('뒤로 가기로 되살린 목록', () => {
    beforeEach(() => {
        api.get.mockReset()
        clearListSnapshots()
    })

    it('상세에서 바뀐 댓글 수를 바로 보이고, 이어서 받은 새 값으로 맞춤', async () => {
        api.get.mockResolvedValueOnce({ data: { content: [post(2), post(1, 3)], last: true } })
        const { events } = open(<Paged />)
        await waitFor(() => expect(rows()).toEqual(['2번 댓글 0', '1번 댓글 3']))

        const back = await visitDetail(events)
        rememberChange(post(1), { commentCount: 4 })
        const answer = holdGet()
        await back()
        expect(rows()).toEqual(['2번 댓글 0', '1번 댓글 4'])

        await answer({ content: [post(3), post(2, 7), post(1, 5)], last: true })
        // 새 글(3)은 끼우지 않아 보던 자리가 밀리지 않음
        expect(rows()).toEqual(['2번 댓글 7', '1번 댓글 5'])
    })

    it('새 값을 받지 못하면 보관한 목록을 그대로 둠', async () => {
        api.get.mockResolvedValueOnce({ data: { content: [post(1, 3)], last: true } })
        const { events } = open(<Paged />)
        await waitFor(() => expect(rows()).toEqual(['1번 댓글 3']))

        const back = await visitDetail(events)
        api.get.mockRejectedValueOnce(new Error('Network Error'))
        await back()
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
        expect(rows()).toEqual(['1번 댓글 3'])
    })

    it('돌아온 뒤 목록을 고치면 먼저 보낸 요청의 응답이 덮지 않음', async () => {
        api.get.mockResolvedValueOnce({ data: { content: [post(2), post(1)], last: true } })
        const { events } = open(<Paged />)
        await waitFor(() => expect(rows()).toHaveLength(2))

        const back = await visitDetail(events)
        const answer = holdGet()
        await back()
        await events.click(screen.getByRole('button', { name: '첫 글 빼기' }))
        await answer({ content: [post(2), post(1, 9)], last: true })
        expect(rows()).toEqual(['1번 댓글 0'])
    })

    it('홈 피드는 활동 안의 리뷰 값을 같은 방식으로 맞춤', async () => {
        const activity = (id, commentCount) => ({ activityId: `REVIEW-${id}`, review: post(id, commentCount) })
        api.get.mockResolvedValueOnce({ data: { items: [activity(2, 0), activity(1, 3)], nextCursor: null } })
        const { events } = open(<Cursor />)
        await waitFor(() => expect(rows()).toHaveLength(2))

        const back = await visitDetail(events)
        rememberChange(post(1), { commentCount: 4 })
        const answer = holdGet()
        await back()
        expect(rows()).toEqual(['2번 댓글 0', '1번 댓글 4'])
        await answer({ items: [activity(2, 1), activity(1, 4)], nextCursor: null })
        expect(rows()).toEqual(['2번 댓글 1', '1번 댓글 4'])
    })

    it('하루 별점 묶음은 최근 평가를 지워도 남고, 새 최근 평가로 바뀌어도 같은 줄로 맞춤', async () => {
        const group = (id) => ({ activityId: id, actor: { id: 7 }, review: post(id), ratingGroup: { date: '2026-12-20', count: 3 } })
        api.get.mockResolvedValueOnce({ data: { items: [group(9), { activityId: 1, review: post(1) }], nextCursor: null } })
        const { events } = open(<Cursor />)
        await waitFor(() => expect(rows()).toHaveLength(2))

        const back = await visitDetail(events)
        rememberChange(post(9), { removed: true })
        const answer = holdGet()
        await back()
        expect(rows()).toEqual(['9번 댓글 0', '1번 댓글 0'])
        await answer({ items: [group(8), { activityId: 1, review: post(1) }], nextCursor: null })
        expect(rows()).toEqual(['8번 댓글 0', '1번 댓글 0'])
    })
})

describe('mergeFresh', () => {
    it('받은 범위 안에서 사라진 항목만 빼고, 뒤로 밀려난 항목은 남김', () => {
        const items = [post(5), post(4), post(3), post(2)]
        // 새 글 6이 앞에 생기고 4는 지워졌으며 2는 다음 페이지로 밀려남
        expect(mergeFresh(items, [post(6), post(5, 1), post(3)]).map(({ id, commentCount }) => [id, commentCount]))
            .toEqual([[5, 1], [3, 0], [2, 0]])
    })

    it('끝까지 받은 목록이면 마지막 항목이 사라져도 뺌', () => {
        expect(mergeFresh([post(2), post(1)], [post(2)], undefined, true).map(({ id }) => id)).toEqual([2])
        expect(mergeFresh([post(1)], [], undefined, true)).toEqual([])
    })
})
