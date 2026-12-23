import { act, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AlbumDetailPage from './AlbumDetailPage'
import ArtistPage from './ArtistPage'
import ListDetailPage from './ListDetailPage'
import ProfilePage from './ProfilePage'
import SongDetailPage from './SongDetailPage'
import UserProfilePage from './UserProfilePage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const user = { id: 1, username: 'me' }
const SONG = { id: 42, itunesTrackId: 1001, title: 'Yellow', artist: 'Coldplay' }

// 화면이 처음 보내는 조회. SONG을 먼저 돌려줘야 평점·상태 조회까지 이어짐.
// 곡의 영상은 그 자리까지 내려가야 조회하므로 LinkedVideo.test에서 확인
const CASES = [
    ['곡 상세(곡 조회 중)', <SongDetailPage key="s" />, '/songs/1001', '/songs/:itunesTrackId', {}, ['/api/songs/itunes/1001']],
    ['곡 상세', <SongDetailPage key="s" />, '/songs/1001', '/songs/:itunesTrackId', { '/api/songs/itunes/1001': SONG }, ['/api/songs/42/ratings', '/api/songs/42/status', '/api/songs/42/posts', '/api/reviews']],
    ['앨범 상세', <AlbumDetailPage key="a" />, '/albums/2001', '/albums/:itunesCollectionId', {}, ['/api/albums/2001', '/api/albums/2001/ratings', '/api/albums/2001/status']],
    ['아티스트 상세', <ArtistPage key="r" />, '/artists/Coldplay?id=55', '/artists/:artistName', {}, ['/api/artists/Coldplay/profile', '/api/artists/55/songs', '/api/artists/Coldplay/albums', '/api/artists/Coldplay/concerts']],
    ['리스트 상세', <ListDetailPage key="l" />, '/lists/7', '/lists/:listId', {}, ['/api/lists/7']],
    ['내 프로필', <ProfilePage key="p" />, '/profile', '/profile', {}, ['/api/users/me', '/api/users/1', '/api/users/me/reviews', '/api/users/me/posts', '/api/users/me/liked-songs', '/api/users/1/picks']],
    ['회원 프로필', <UserProfilePage key="u" />, '/users/2', '/users/:userId', {}, ['/api/users/2', '/api/users/2/picks']],
]

describe('화면을 떠나면 진행 중인 조회 취소', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
        console.error.mockRestore()
        api.get.mockReset()
    })

    it.each(CASES)('%s', async (_name, ui, route, path, ready, urls) => {
        // 실제 axios처럼 취소되면 CanceledError로 거절하고, 그 밖에는 응답하지 않음
        api.get.mockImplementation((url, config) => {
            if (ready[url]) return Promise.resolve({ data: ready[url] })
            return new Promise((_, reject) => {
                config?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('canceled'), { name: 'CanceledError', code: 'ERR_CANCELED' })))
            })
        })
        const signalOf = (url) => api.get.mock.calls.find(([called]) => called.split('?')[0] === url)?.[1]?.signal

        const { unmount } = renderWithProviders(ui, { route, path, user })
        await waitFor(() => urls.forEach((url) => expect(signalOf(url), url).toBeInstanceOf(AbortSignal)))
        unmount()
        await act(async () => {})

        urls.forEach((url) => expect(signalOf(url).aborted, url).toBe(true))
        expect(console.error).not.toHaveBeenCalled()
    })
})
