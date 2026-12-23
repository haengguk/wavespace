import { useState } from 'react'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import AvatarStack from './AvatarStack'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const FOLLOWED = '/api/songs/42/raters/followed'
const ME = { user: { username: 'me' } }
const person = (id, username) => ({ id, username, avatarPath: null, operator: false })
const line = () => screen.getByTestId('line')
const renderStack = (props, options) => renderWithProviders(
    <div data-testid="line"><AvatarStack followedUrl={FOLLOWED} total={2} shownIds={[]} {...props} /></div>, options)

describe('AvatarStack', () => {
    beforeEach(() => { api.get.mockReset() })

    it('팔로우한 사람이 평가했으면 가장 최근 한 명과 나머지 인원을 보이고 이름은 그 회원 프로필로 감', async () => {
        api.get.mockResolvedValue({ data: [person(7, '밤편지'), person(8, 'listener')] })
        renderStack({ total: 1180 }, ME)

        expect(await screen.findByRole('link', { name: '밤편지' })).toHaveAttribute('href', '/users/7')
        expect(line()).toHaveTextContent('밤편지님 외 1,179명이 평가했습니다')
        expect(screen.queryByText('listener')).toBeNull()
        expect(api.get).toHaveBeenCalledExactlyOnceWith(FOLLOWED, expect.anything())
        // 아바타 링크는 이름 링크와 같은 곳이라 탭 순서와 낭독에서 뺌
        expect(screen.getAllByRole('link')).toHaveLength(1)
    })

    it('평가한 사람이 그 한 명뿐이면 나머지 인원을 말하지 않음', async () => {
        api.get.mockResolvedValue({ data: [person(7, '밤편지')] })
        renderStack({ total: 1 }, ME)

        await screen.findByRole('link', { name: '밤편지' })
        expect(line()).toHaveTextContent(/밤편지님이 평가했습니다$/)
    })

    it('인기 리뷰에 이미 보이는 사람은 건너뜀', async () => {
        api.get.mockResolvedValue({ data: [person(7, '밤편지'), person(8, 'listener')] })
        renderStack({ total: 3, shownIds: [7, 20] }, ME)

        await screen.findByRole('link', { name: 'listener' })
        expect(line()).toHaveTextContent('listener님 외 2명이 평가했습니다')
    })

    it('팔로우한 사람이 모두 인기 리뷰에 보이면 인원만. 평균 아래에 인원이 이미 있는 md 미만에서는 뺌', async () => {
        api.get.mockResolvedValue({ data: [person(7, '밤편지')] })
        renderStack({ shownIds: [7] }, ME)

        await waitFor(() => expect(line()).toHaveTextContent(/^2명이 평가했습니다$/))
        expect(line().firstChild).toHaveClass('hidden', 'md:block')
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('인기 리뷰를 모르는 동안은 이름이 바뀌어 보이지 않게 기다림', async () => {
        api.get.mockResolvedValue({ data: [person(7, '밤편지')] })
        function Page() {
            const [shownIds, setShownIds] = useState(null)
            return (
                <>
                    <button type="button" onClick={() => setShownIds([])}>인기 리뷰 도착</button>
                    <div data-testid="line"><AvatarStack followedUrl={FOLLOWED} total={2} shownIds={shownIds} /></div>
                </>
            )
        }
        const { events } = renderWithProviders(<Page />, ME)

        await waitFor(() => expect(api.get).toHaveBeenCalled())
        expect(line()).toBeEmptyDOMElement()

        await events.click(screen.getByRole('button', { name: '인기 리뷰 도착' }))
        expect(await screen.findByRole('link', { name: '밤편지' })).toBeInTheDocument()
    })

    it('로그인 전에는 요청 없이 바로 인원만', () => {
        renderStack({ total: 1200, shownIds: null })

        expect(line()).toHaveTextContent(/^1,200명이 평가했습니다$/)
        expect(api.get).not.toHaveBeenCalled()
    })

    it('팔로우한 사람을 불러오지 못하면 인원만', async () => {
        api.get.mockRejectedValue(new Error('network'))
        renderStack({}, ME)

        await waitFor(() => expect(line()).toHaveTextContent(/^2명이 평가했습니다$/))
    })

    it('평가가 없으면 줄을 그리지 않음', () => {
        renderStack({ total: 0 })
        expect(line()).toBeEmptyDOMElement()
    })

    it('긴 이름은 말줄임하되 링크의 넓힌 눌림 영역은 자르지 않음', async () => {
        api.get.mockResolvedValue({ data: [person(7, 'a'.repeat(20))] })
        renderStack({ total: 184 }, ME)

        const link = await screen.findByRole('link', { name: 'a'.repeat(20) })
        expect(link).toHaveClass('mb-hit')
        expect(link.closest('.truncate')).toHaveClass('mb-hit-box')
    })
})
