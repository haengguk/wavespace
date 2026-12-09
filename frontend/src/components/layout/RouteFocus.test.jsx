import { screen, waitFor } from '@testing-library/react'
import { Link, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import AlbumDetailPage from '../../pages/AlbumDetailPage'
import ConcertDetailPage from '../../pages/ConcertDetailPage'
import ListDetailPage from '../../pages/ListDetailPage'
import PostDetailPage from '../../pages/PostDetailPage'
import SetlistDetailPage from '../../pages/SetlistDetailPage'
import SongDetailPage from '../../pages/SongDetailPage'
import UserProfilePage from '../../pages/UserProfilePage'
import RouteFocus from './RouteFocus'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../utils/logError', () => ({ logError: vi.fn() }))

const networkError = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
const notFound = () => Object.assign(new Error('Not Found'), { response: { status: 404 } })

// 첫 화면에서 링크로 상세 화면에 들어가 경로 이동 초점 처리를 거침
function renderFrom(target) {
    return renderWithProviders(
        <>
            <RouteFocus />
            <main id="main">
                <Routes>
                    <Route path="/" element={<Link to={target}>상세로 이동</Link>} />
                    <Route path="/songs/:itunesTrackId" element={<SongDetailPage />} />
                    <Route path="/albums/:itunesCollectionId" element={<AlbumDetailPage />} />
                    <Route path="/lists/:listId" element={<ListDetailPage />} />
                    <Route path="/concerts/:kopisId" element={<ConcertDetailPage />} />
                    <Route path="/setlists/:setlistId" element={<SetlistDetailPage />} />
                    <Route path="/board/:postId" element={<PostDetailPage />} />
                    <Route path="/users/:userId" element={<UserProfilePage />} />
                </Routes>
            </main>
        </>,
    )
}

const CASES = [
    ['/songs/1001', '곡 정보를 불러오지 못했습니다', '곡 정보를 찾을 수 없습니다.'],
    ['/albums/2001', '앨범 정보를 불러오지 못했습니다', '앨범을 찾을 수 없습니다'],
    ['/lists/5', '리스트를 불러오지 못했습니다', '리스트를 찾을 수 없습니다'],
    ['/concerts/PF123456', '공연 정보를 불러오지 못했습니다', '페이지를 찾을 수 없습니다'],
    ['/setlists/63de4613', '세트리스트를 불러오지 못했습니다', '페이지를 찾을 수 없습니다'],
    ['/board/3', '게시글을 불러오지 못했습니다', '게시글을 찾을 수 없습니다'],
    ['/users/9', '프로필을 불러오지 못했습니다', '사용자를 찾을 수 없습니다'],
]

describe('RouteFocus 상세 화면 오류·없음 상태', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it.each(CASES)('%s 불러오기 실패: 초점이 h1 오류 제목으로 가고 alert로 알림', async (path, errorTitle) => {
        api.get.mockImplementation(() => Promise.reject(networkError()))
        const { events } = renderFrom(path)

        await events.click(screen.getByRole('link', { name: '상세로 이동' }))

        const heading = await screen.findByRole('heading', { level: 1, name: errorTitle })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).not.toBeNull()
    })

    it.each(CASES)('%s 없음(404): 초점이 h1 안내 제목으로 가고 alert는 쓰지 않음', async (path, _errorTitle, notFoundTitle) => {
        api.get.mockImplementation(() => Promise.reject(notFound()))
        const { events } = renderFrom(path)

        await events.click(screen.getByRole('link', { name: '상세로 이동' }))

        const heading = await screen.findByRole('heading', { level: 1, name: notFoundTitle })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).toBeNull()
    })
})
