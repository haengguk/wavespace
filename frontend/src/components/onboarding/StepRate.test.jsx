import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import StepRate from './StepRate'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const song = (id) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: '가수', album: '앨범', imageUrl: null, releaseYear: 2024, genre: 'Pop' })
const firstPage = { content: [song(1), song(2)], last: false }

describe('StepRate 추천 곡 더 보기', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('더 불러오기에 실패하면 단추 아래에 알리고, 다시 눌러 성공하면 안내를 지움', async () => {
        let morePage = Promise.reject(new Error('network'))
        morePage.catch(() => {})
        api.get.mockImplementation((url) => {
            if (url === '/api/users/me/reviews') return Promise.resolve({ data: [] })
            if (url.includes('page=0')) return Promise.resolve({ data: firstPage })
            return morePage
        })
        const { events } = renderWithProviders(<StepRate me={{ preferredGenres: [] }} />)

        await events.click(await screen.findByRole('button', { name: '더 보기' }))

        expect(await screen.findByText('추천 곡을 더 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.')).toBeInTheDocument()

        morePage = Promise.resolve({ data: { content: [song(3)], last: true } })
        await events.click(screen.getByRole('button', { name: '더 보기' }))

        expect(await screen.findByText('곡 3')).toBeInTheDocument()
        expect(screen.queryByText('추천 곡을 더 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.')).not.toBeInTheDocument()
    })
})
