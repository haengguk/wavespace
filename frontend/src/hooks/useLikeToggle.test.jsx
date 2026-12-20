import { useState } from 'react'
import { act, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import useLikeToggle from './useLikeToggle'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const URL = '/api/reviews/7/like'
const FAILED = /좋아요를 반영하지 못했습니다/

function LikeButton({ liked = false, count = 0 }) {
    const [review, toggle] = useLikeToggle(URL, { id: 7, createdAt: '2026-12-01T10:00:00', liked, likeCount: count })
    return <button type="button" aria-pressed={review.liked} onClick={toggle}>좋아요 {review.likeCount}</button>
}

const renderLike = (props, options = { user: { id: 1, username: 'june' } }) => renderWithProviders(<LikeButton {...props} />, { route: '/reviews?sort=popular', ...options })
const button = () => screen.getByRole('button', { name: /^좋아요/ })
const expectState = (pressed, count) => {
    expect(button()).toHaveAttribute('aria-pressed', String(pressed))
    expect(button()).toHaveTextContent(`좋아요 ${count}`)
}

// 응답 시점을 직접 정하는 요청
function holdPost() {
    let settle
    api.post.mockImplementationOnce(() => new Promise((resolve, reject) => { settle = { resolve, reject } }))
    return {
        succeed: () => act(async () => settle.resolve({})),
        fail: () => act(async () => settle.reject(new Error('Network Error'))),
    }
}

describe('useLikeToggle', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('응답을 기다리지 않고 눌림과 수를 먼저 바꾸고, 성공하면 그대로 유지', async () => {
        const request = holdPost()
        const { events } = renderLike({ count: 3 })

        await events.click(button())
        expectState(true, 4)
        expect(api.post).toHaveBeenCalledExactlyOnceWith(URL)

        await request.succeed()
        expectState(true, 4)
        expect(screen.queryByText(FAILED)).toBeNull()
    })

    it('실패하면 누르기 전 눌림과 수로 되돌리고 알림', async () => {
        const request = holdPost()
        const { events } = renderLike({ liked: true, count: 4 })

        await events.click(button())
        expectState(false, 3)

        await request.fail()
        expectState(true, 4)
        expect(await screen.findByText(FAILED)).toBeInTheDocument()
    })

    it('응답 전에 다시 누르면 바로 반대로 보이고, 요청은 겹치지 않게 이어서 보냄', async () => {
        const first = holdPost()
        const second = holdPost()
        const { events } = renderLike({ count: 0 })

        await events.click(button())
        await events.click(button())
        expectState(false, 0)
        expect(api.post).toHaveBeenCalledTimes(1)

        await first.succeed()
        expect(api.post).toHaveBeenCalledTimes(2)
        await second.succeed()
        expectState(false, 0)
    })

    it('응답 전에 세 번 눌러 처음 누른 상태로 돌아오면 한 번만 보냄', async () => {
        const request = holdPost()
        const { events } = renderLike({ count: 0 })

        await events.tripleClick(button())
        await request.succeed()

        expectState(true, 1)
        expect(api.post).toHaveBeenCalledTimes(1)
    })

    it('누르기 전에 보낸 요청의 옛날 값이 늦게 와도 누른 상태를 유지', async () => {
        api.post.mockResolvedValue({})
        const received = [{ liked: false, count: 3 }, { liked: false, count: 5 }, { liked: true, count: 6 }]
        function Received() {
            const [step, setStep] = useState(0)
            return (
                <>
                    <LikeButton {...received[step]} />
                    <button type="button" onClick={() => setStep(step + 1)}>다시 받기</button>
                </>
            )
        }
        const { events } = renderWithProviders(<Received />, { user: { id: 1, username: 'june' } })
        await events.click(button())
        expectState(true, 4)

        await events.click(screen.getByRole('button', { name: '다시 받기' }))
        expectState(true, 6)
        await events.click(screen.getByRole('button', { name: '다시 받기' }))
        expectState(true, 6)
    })

    it('실패로 되돌린 뒤에도 잠기지 않고 다시 누를 수 있음', async () => {
        const request = holdPost()
        const { events } = renderLike({ count: 0 })
        await events.click(button())
        await request.fail()

        api.post.mockResolvedValueOnce({})
        await events.click(button())
        expectState(true, 1)
        expect(api.post).toHaveBeenCalledTimes(2)
    })

    it('눌려 있는데 수가 0으로 왔어도 취소할 때 음수가 되지 않음', async () => {
        api.post.mockResolvedValue({})
        const { events } = renderLike({ liked: true, count: 0 })

        await events.click(button())
        expectState(false, 0)
    })

    it('로그인 전이면 바꾸지 않고 로그인 화면으로 보내며 보던 주소를 남김', async () => {
        const { events, getLocation } = renderLike({ count: 3 }, { user: null })

        await events.click(button())

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from).toMatchObject({ pathname: '/reviews', search: '?sort=popular' })
        expectState(false, 3)
        expect(api.post).not.toHaveBeenCalled()
    })
})
