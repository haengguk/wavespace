import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import ReviewSideLists from './ReviewSideLists'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const written = (id) => ({ id, username: `listener${id}`, userId: id, rating: 4, headline: '', comment: `감상 ${id}`, likeCount: 0 })
const SONG = { type: 'SONG', songId: 42, itunesId: 1001, title: 'Yellow' }
const ALBUM = { type: 'ALBUM', itunesId: 2001, title: 'Parachutes' }
const ARTIST = { type: 'ARTIST', itunesId: 657515, title: 'Radiohead' }

const renderLists = (target) => renderWithProviders(<ReviewSideLists review={{ id: 5, target, author: null }} />)

describe('ReviewSideLists 같은 대상의 다른 리뷰', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it.each([
        ['곡', SONG, '/songs/1001?tab=reviews'],
        ['앨범', ALBUM, '/albums/2001?tab=reviews'],
        ['아티스트', ARTIST, '/artists/Radiohead?id=657515&tab=reviews'],
        ['ID를 모르는 아티스트', { ...ARTIST, itunesId: null }, '/artists/Radiohead?tab=reviews'],
    ])('%s의 모두 보기는 그 화면의 리뷰 탭', async (_, target, href) => {
        api.get.mockResolvedValue({ data: { content: [written(1)], last: true } })
        renderLists(target)

        expect(await screen.findByRole('heading', { name: /다른 리뷰$/ })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /모두 보기/ })).toHaveAttribute('href', href)
    })

    it('곡은 별점만 남긴 평가가 앞자리를 채워도 사라지지 않도록 글이 있는 리뷰만 인기순으로 조회', async () => {
        const ratingOnly = Array.from({ length: 20 }, (_, i) => ({ ...written(100 + i), comment: '' }))
        api.get.mockImplementation((url) => Promise.resolve({
            data: { content: url === '/api/reviews?songId=42&hasText=true&sort=likes&size=20' ? [written(1), written(2)] : ratingOnly, last: true },
        }))
        renderLists(SONG)

        expect(await screen.findByText('감상 1')).toBeInTheDocument()
        expect(screen.getByText('감상 2')).toBeInTheDocument()
    })

    it('제목이 있으면 본문과 함께 보이고, 별 옆 숫자와 천 단위를 끊은 좋아요 수를 둠', async () => {
        api.get.mockResolvedValue({
            data: { content: [{ ...written(1), rating: 3.5, headline: '밤에 듣는 곡', likeCount: 1234 }, { ...written(2), headline: '제목만', comment: '' }], last: true },
        })
        renderLists(SONG)

        const both = await screen.findByRole('link', { name: /밤에 듣는 곡/ })
        expect(both).toHaveTextContent(/listener1.*3\.5.*밤에 듣는 곡.*감상 1.*좋아요 1,234/)
        expect(both).toHaveAccessibleName(/5점 만점에 3\.5점/)
        expect(screen.getByRole('link', { name: /제목만/ })).toHaveTextContent(/listener2.*제목만.*좋아요 0/)
    })
})
