import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { WITHDRAWN_NAME } from '../../utils/userName'
import AvatarStack from './AvatarStack'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const review = (userId, username) => ({ id: 100 + (userId ?? 0), userId, username, avatarPath: null })
const respond = (content, totalElements = content.length) => api.get.mockResolvedValue({ data: { content, totalElements } })
const renderStack = (options) => renderWithProviders(<div data-testid="line"><AvatarStack reviewsUrl="/api/songs/42/reviews" /></div>, options)
const line = () => screen.getByTestId('line')

describe('AvatarStack', () => {
    beforeEach(() => api.get.mockReset())

    it('가장 최근에 평가한 회원 한 명과 나머지 인원을 한 문장으로 보이고 이름은 그 회원 프로필로 감', async () => {
        respond([review(7, '밤편지'), review(8, 'listener')], 1180)
        renderStack()

        const link = await screen.findByRole('link', { name: '밤편지' })
        expect(link).toHaveAttribute('href', '/users/7')
        expect(line()).toHaveTextContent('밤편지님 외 1,179명이 평가했습니다')
        expect(screen.queryByText('listener')).toBeNull()
        expect(api.get).toHaveBeenCalledWith('/api/songs/42/reviews?size=5', expect.anything())
        // 아바타 링크는 이름 링크와 같은 곳이라 탭 순서와 낭독에서 뺌
        expect(screen.getAllByRole('link')).toHaveLength(1)
    })

    it('한 명뿐이면 나머지 인원을 말하지 않고, 본인이면 내 프로필로 감', async () => {
        respond([review(1, 'me')])
        renderStack({ user: { username: 'me' } })

        expect(await screen.findByRole('link', { name: 'me' })).toHaveAttribute('href', '/profile')
        expect(line()).toHaveTextContent(/me님이 평가했습니다$/)
    })

    it('가장 최근 평가자가 탈퇴했으면 다음 회원을 보임', async () => {
        respond([review(null, null), review(9, WITHDRAWN_NAME), review(8, 'listener')], 3)
        renderStack()

        expect(await screen.findByRole('link', { name: 'listener' })).toHaveAttribute('href', '/users/8')
        expect(line()).toHaveTextContent('listener님 외 2명이 평가했습니다')
    })

    it('탈퇴한 사람뿐이면 이름 없이 인원만', async () => {
        respond([review(null, null)], 1200)
        renderStack()

        expect(await screen.findByText('1,200')).toBeInTheDocument()
        expect(line()).toHaveTextContent(/^1,200명이 평가했습니다$/)
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('평가가 없으면 줄을 그리지 않음', async () => {
        respond([], 0)
        renderStack()

        await waitFor(() => expect(api.get).toHaveBeenCalled())
        expect(line()).toBeEmptyDOMElement()
    })

    it('긴 이름은 말줄임하되 링크의 넓힌 눌림 영역은 자르지 않음', async () => {
        respond([review(7, 'a'.repeat(20))], 184)
        renderStack()

        const link = await screen.findByRole('link', { name: 'a'.repeat(20) })
        expect(link).toHaveClass('mb-hit')
        expect(link.closest('.truncate')).toHaveClass('mb-hit-box')
    })
})
