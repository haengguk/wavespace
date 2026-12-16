import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useSearchParams } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchDigSession, saveDigFeedback, undoDigFeedback } from '../../api/dig'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import DigSession from './DigSession'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../api/dig', async (importOriginal) => ({
    ...(await importOriginal()),
    fetchDigSession: vi.fn(),
    saveDigFeedback: vi.fn(),
    undoDigFeedback: vi.fn(),
}))

const player = {
    current: null,
    playing: false,
    error: '',
    play: vi.fn(),
    toggle: vi.fn(),
    seek: vi.fn(),
    close: vi.fn(),
    stopHidden: vi.fn(),
    isCurrent: () => false,
    subscribeProgress: () => () => {},
    getProgress: () => IDLE_PROGRESS,
}

// 화면의 조건 도구 대신 주소의 친숙도만 바꾸는 단추
function Picker() {
    const [, setSearchParams] = useSearchParams()
    return <button type="button" onClick={() => setSearchParams({ familiarity: 'FAMILIAR' })}>조건 바꾸기</button>
}

describe('DigSession', () => {
    it('곡을 불러오는 동안은 누를 수 없는 주 단추 대신 상태 문구로 알림', () => {
        fetchDigSession.mockReturnValue(new Promise(() => {}))
        renderWithProviders(
            <PlayerContext.Provider value={player}>
                <DigSession />
            </PlayerContext.Provider>,
            { route: '/dig', user: { id: 1, username: 'me' } },
        )

        expect(screen.getByText('곡을 불러오고 있습니다.')).toHaveAttribute('role', 'status')
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('조회에 실패한 뒤 다른 조건을 고르면 응답을 기다리는 동안 이전 오류 대신 불러오는 중으로 알리고 고른 단추의 초점 유지', async () => {
        fetchDigSession.mockRejectedValueOnce(new Error('boom')).mockReturnValue(new Promise(() => {}))
        const { events } = renderWithProviders(
            <PlayerContext.Provider value={player}>
                <DigSession picker={<Picker />} />
            </PlayerContext.Provider>,
            { route: '/dig?familiarity=NEW', user: { id: 1, username: 'me' } },
        )
        expect(await screen.findByText('디깅할 곡을 불러오지 못했습니다.')).toBeInTheDocument()

        const pick = screen.getByRole('button', { name: '조건 바꾸기' })
        await events.click(pick)

        expect(screen.queryByText('디깅할 곡을 불러오지 못했습니다.')).toBeNull()
        expect(screen.getByText('곡을 불러오고 있습니다.')).toBeInTheDocument()
        expect(pick).toHaveFocus()
    })

    describe('판단 저장 실패 알림', () => {
        const cardOf = (itunesTrackId, title) => ({ source: 'GENRE_POPULAR', song: { itunesTrackId, title, artist: '가수', imageUrl: '' } })
        const LONG = 'It\'s the End of the World As We Know It (And I Feel Fine) [Live from Georgia]'
        const start = async (titles = ['Can\'t Stop', '봄날', 'Adele']) => {
            fetchDigSession.mockResolvedValue({ status: 'READY', cards: titles.map((title, index) => cardOf(index + 1, title)) })
            const view = renderWithProviders(
                <PlayerContext.Provider value={player}>
                    <DigSession />
                </PlayerContext.Provider>,
                { route: '/dig', user: { id: 1, username: 'me' } },
            )
            await view.events.click(await screen.findByRole('button', { name: '디깅 시작' }))
            return view
        }
        // 응답을 손에 쥐고 실패·성공 시점을 정함
        const pending = (mock) => {
            let settle
            mock.mockImplementationOnce(() => new Promise((resolve, reject) => { settle = { resolve, reject } }))
            return {
                fail: () => act(async () => settle.reject(new Error('boom'))),
                succeed: () => act(async () => settle.resolve({})),
            }
        }
        const press = (name) => fireEvent.click(screen.getByRole('button', { name }))

        beforeEach(() => {
            window.scrollTo = vi.fn()
            saveDigFeedback.mockReset()
            undoDigFeedback.mockReset()
        })

        it('곡 이름과 안 된 동작을 알리고, 같은 카드에서 다시 실패하면 줄을 서지 않고 바꿔 끼움', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('Can\'t Stop을 담지 못했습니다. 잠시 후 다시 시도해 주세요.')

            const skip = pending(saveDigFeedback)
            press('넘기기')
            await skip.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('Can\'t Stop을 넘기지 못했습니다. 잠시 후 다시 시도해 주세요.')
        })

        it('새로 판단하면 앞 오류를 걷어 다음 곡 카드에 남지 않음', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()

            const skip = pending(saveDigFeedback)
            press('넘기기')
            expect(screen.getByRole('alert')).toHaveAttribute('data-closing', 'true')
            await skip.succeed()
            await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
            expect(screen.getByText('2 / 3')).toBeInTheDocument()
        })

        it('평가 창을 열 때도 앞 오류를 걷음', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()

            press('평가')
            expect(screen.getByText(/담지 못했습니다/).closest('[role="alert"]')).toHaveAttribute('data-closing', 'true')
        })

        it('되돌리기 실패도 곡 이름을 넣어 같은 종류로 알림', async () => {
            await start(['봄날', 'Adele'])
            saveDigFeedback.mockResolvedValueOnce({})
            press('넘기기')
            await waitFor(() => expect(screen.getByRole('button', { name: '되돌리기' })).toBeEnabled())

            const undo = pending(undoDigFeedback)
            await act(async () => {})
            press('되돌리기')
            await undo.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('봄날을 되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.')

            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('Adele을 담지 못했습니다. 잠시 후 다시 시도해 주세요.')
        })

        it('긴 제목은 40자에서 자르고 조사는 "곡"에 붙임', async () => {
            await start([LONG])
            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('It\'s the End of the World As We Know It… 곡을 담지 못했습니다. 잠시 후 다시 시도해 주세요.')
        })
    })
})
