import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useSearchParams } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchDigSession, saveDigFeedback, undoDigFeedback } from '../../api/dig'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { setMediaMatches } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import DigSession from './DigSession'
import { SWIPE_GUIDE } from './useSwipeHint'
import { clearFeedback } from './feedbackQueue'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../api/dig', async (importOriginal) => ({
    ...(await importOriginal()),
    fetchDigSession: vi.fn(),
    saveDigFeedback: vi.fn(),
    undoDigFeedback: vi.fn(),
}))

// 평가 창은 지연 로딩이라 첫 변환이 findBy 대기 시간을 넘기지 않도록 미리 불러 둠
beforeAll(() => import('../ui/ReviewDialog'))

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

    describe('카드 판단과 저장', () => {
        const cardOf = (itunesTrackId, title) => ({
            source: 'GENRE_POPULAR',
            previewUrl: `https://example.test/${itunesTrackId}.m4a`,
            song: { itunesTrackId, title, artist: '가수', imageUrl: `https://example.test/${itunesTrackId}/100x100bb.jpg` },
        })
        const LONG = 'It\'s the End of the World As We Know It (And I Feel Fine) [Live from Georgia]'
        const REFUSED = Object.assign(new Error('bad request'), { response: { status: 400 } })
        const start = async (titles = ['Can\'t Stop', '봄날', 'Adele', '밤편지']) => {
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
        // 응답을 손에 쥐고 실패·성공 시점을 정함. 4xx는 다시 보내지 않아 바로 실패로 끝남
        const pending = (mock) => {
            let settle
            mock.mockImplementationOnce(() => new Promise((resolve, reject) => { settle = { resolve, reject } }))
            return {
                fail: () => act(async () => settle.reject(REFUSED)),
                succeed: () => act(async () => settle.resolve({})),
            }
        }
        const press = (name) => fireEvent.click(screen.getByRole('button', { name }))
        const savedIds = () => saveDigFeedback.mock.calls.map(([id, body]) => `${id} ${body.action}`)
        const playedIds = () => player.play.mock.calls.map(([queue]) => queue[0].id)
        const kept = () => screen.queryByText('담은 곡', { selector: 'p' })?.textContent ?? null

        beforeEach(() => {
            window.scrollTo = vi.fn()
            player.play.mockReset()
            player.stopHidden.mockReset()
            saveDigFeedback.mockReset().mockResolvedValue({})
            undoDigFeedback.mockReset().mockResolvedValue({})
        })

        afterEach(() => {
            clearFeedback()
        })

        it('저장을 기다리지 않고 이어서 넘기며, 재생은 바로 하고 저장은 누른 순서대로 하나씩 보냄', async () => {
            await start()
            const first = pending(saveDigFeedback)
            press('담기')
            press('넘기기')
            press('담기')

            expect(screen.getByText('4 / 4')).toBeInTheDocument()
            expect(playedIds()).toEqual(['1', '2', '3', '4'])
            expect(savedIds()).toEqual(['1 SAVE'])
            expect(kept()).toBe('담은 곡 2')

            await first.succeed()
            expect(savedIds()).toEqual(['1 SAVE', '2 SKIP', '3 SAVE'])
        })

        it('저장에 실패하면 카드로 돌아가지 않고 담은 곡에서 빼며 곡 이름으로 알리고, 다음 판단이 알림을 걷지 않음', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            press('담기')
            expect(kept()).toBe('담은 곡 2')

            await save.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('Can\'t Stop을 담지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.')
            expect(kept()).toBe('담은 곡 1')
            expect(screen.getByText('3 / 4')).toBeInTheDocument()
            expect(playedIds().at(-1)).toBe('3')

            press('넘기기')
            expect(screen.getByRole('alert')).toHaveTextContent('Can\'t Stop을 담지 못했습니다.')
            expect(screen.getByRole('alert')).not.toHaveAttribute('data-closing')
        })

        it('여러 곡이 실패하면 서로 덮지 않고 하나씩 이어서 알림', async () => {
            const { events } = await start()
            saveDigFeedback.mockRejectedValue(REFUSED)
            press('담기')
            press('넘기기')
            await act(async () => {})
            expect(kept()).toBeNull()

            expect(screen.getByRole('alert')).toHaveTextContent('Can\'t Stop을 담지 못했습니다.')
            await events.click(screen.getByRole('button', { name: '알림 닫기' }))
            await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('봄날을 넘긴 기록을 저장하지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.'))
        })

        it('평가 창이 열려 있는 동안 난 실패는 창을 닫으면 알림', async () => {
            const { events } = await start()
            const save = pending(saveDigFeedback)
            press('담기')
            press('평가')
            const dialog = await screen.findByRole('dialog')

            await save.fail()
            expect(screen.queryByText(/담지 못했습니다/)).toBeNull()

            await events.click(within(dialog).getByRole('button', { name: '닫기' }))
            expect(await screen.findByText(/Can't Stop을 담지 못했습니다/)).toBeInTheDocument()
        })

        it('아직 보내지 않은 판단을 되돌리면 저장도 취소도 보내지 않고 직전 카드를 다시 재생함', async () => {
            await start()
            const first = pending(saveDigFeedback)
            press('넘기기')
            press('담기')
            press('되돌리기')

            expect(screen.getByText('2 / 4')).toBeInTheDocument()
            expect(playedIds().at(-1)).toBe('2')
            expect(kept()).toBeNull()

            await first.succeed()
            expect(savedIds()).toEqual(['1 SKIP'])
            expect(undoDigFeedback).not.toHaveBeenCalled()
        })

        it('보내는 중인 판단을 되돌리면 저장이 끝난 뒤 취소 요청을 보냄', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            press('되돌리기')
            expect(screen.getByText('1 / 4')).toBeInTheDocument()
            expect(undoDigFeedback).not.toHaveBeenCalled()

            await save.succeed()
            expect(undoDigFeedback).toHaveBeenCalledExactlyOnceWith(1)
        })

        it('보내는 중에 되돌린 저장이 실패하면 취소할 것이 없어 요청도 알림도 없음', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            press('되돌리기')
            await save.fail()

            expect(undoDigFeedback).not.toHaveBeenCalled()
            expect(screen.queryByRole('alert')).toBeNull()
        })

        it('되돌리기를 거듭 누르면 첫 곡까지 한 장씩 돌아가고, 저장한 판단을 돌아간 순서대로 취소함', async () => {
            await start()
            ;['담기', '넘기기', '담기'].forEach(press)
            await act(async () => {})
            expect(kept()).toBe('담은 곡 2')
            player.play.mockClear()

            press('되돌리기')
            expect(screen.getByText('3 / 4')).toBeInTheDocument()
            expect(kept()).toBe('담은 곡 1')
            press('되돌리기')
            press('되돌리기')
            expect(screen.getByText('1 / 4')).toBeInTheDocument()
            expect(playedIds()).toEqual(['3', '2', '1'])
            expect(kept()).toBeNull()
            expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()

            await act(async () => {})
            expect(undoDigFeedback.mock.calls).toEqual([[3], [2], [1]])
        })

        it('되돌아가다 다시 판단하면 그 판단부터 다시 되돌릴 수 있음', async () => {
            await start()
            ;['넘기기', '넘기기', '넘기기', '되돌리기', '되돌리기', '담기'].forEach(press)
            expect(screen.getByText('3 / 4')).toBeInTheDocument()
            expect(kept()).toBe('담은 곡 1')

            press('되돌리기')
            expect(screen.getByText('2 / 4')).toBeInTheDocument()
            expect(kept()).toBeNull()
            press('되돌리기')
            expect(screen.getByText('1 / 4')).toBeInTheDocument()
        })

        it('되돌리지 못하면 곡 이름으로 알리며 카드를 옮기지 않고, 그 앞 곡은 계속 되돌릴 수 있음', async () => {
            await start()
            press('넘기기')
            press('넘기기')
            await act(async () => {})
            const undo = pending(undoDigFeedback)
            press('되돌리기')
            expect(screen.getByText('2 / 4')).toBeInTheDocument()

            await undo.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('봄날을 되돌리지 못했습니다. 다시 담거나 넘겨 주세요.')
            expect(screen.getByText('2 / 4')).toBeInTheDocument()

            press('되돌리기')
            expect(screen.getByText('1 / 4')).toBeInTheDocument()
        })

        it('별점을 준 곡 앞으로는 되돌리지 않음', async () => {
            const { events } = await start()
            press('넘기기')
            press('평가')
            const dialog = await screen.findByRole('dialog')
            await events.click(within(dialog).getByRole('radio', { name: '4점' }))
            await events.click(within(dialog).getByRole('button', { name: '평가 등록' }))
            await waitFor(() => expect(screen.getByText('3 / 4')).toBeInTheDocument())
            expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()

            press('넘기기')
            press('되돌리기')
            expect(screen.getByText('3 / 4')).toBeInTheDocument()
            expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
        })

        it('저장에 실패한 직전 카드도 되돌리기로 돌아올 수 있음', async () => {
            await start()
            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()
            press('되돌리기')

            expect(screen.getByText('1 / 4')).toBeInTheDocument()
            expect(undoDigFeedback).not.toHaveBeenCalled()
        })

        it('마지막 곡은 저장이 끝난 뒤에 다음 판을 받고, 그 저장이 실패하면 요약의 담은 곡에서도 빠짐', async () => {
            await start(['Can\'t Stop', '봄날'])
            press('담기')
            await act(async () => {})
            const last = pending(saveDigFeedback)
            press('담기')

            expect(await screen.findByRole('region', { name: '2곡 중 2곡을 담았습니다.' })).toBeInTheDocument()
            const before = fetchDigSession.mock.calls.length
            await last.fail()

            expect(screen.getByRole('region', { name: '2곡 중 1곡을 담았습니다.' })).toBeInTheDocument()
            await waitFor(() => expect(fetchDigSession.mock.calls.length).toBe(before + 1))
        })

        it('마지막 곡을 저장하는 중에 한 번 더를 누르면 저장이 끝난 뒤에 새 묶음을 받음', async () => {
            await start(['Can\'t Stop'])
            const last = pending(saveDigFeedback)
            press('담기')
            const before = fetchDigSession.mock.calls.length
            press('한 번 더')
            expect(screen.getByText('곡을 불러오고 있습니다.')).toBeInTheDocument()
            expect(fetchDigSession.mock.calls.length).toBe(before)

            await last.succeed()
            expect(await screen.findByRole('button', { name: '디깅 시작' })).toBeInTheDocument()
            expect(fetchDigSession.mock.calls.length).toBe(before + 1)
        })

        it('화면을 떠나도 남은 저장은 보내고, 떠난 뒤에는 실패해도 소리를 틀거나 알리지 않음', async () => {
            const { unmount } = await start()
            const first = pending(saveDigFeedback)
            press('담기')
            press('넘기기')
            unmount()
            const plays = player.play.mock.calls.length

            saveDigFeedback.mockRejectedValue(REFUSED)
            await first.succeed()
            expect(savedIds()).toEqual(['1 SAVE', '2 SKIP'])
            expect(player.play).toHaveBeenCalledTimes(plays)
        })

        it('긴 제목은 40자에서 자르고 조사는 "곡"에 붙임', async () => {
            await start([LONG, '봄날'])
            const save = pending(saveDigFeedback)
            press('담기')
            await save.fail()
            expect(screen.getByRole('alert')).toHaveTextContent('It\'s the End of the World As We Know It… 곡을 담지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.')
        })

        it('키를 누르고 있어도 한 장만 넘어감', async () => {
            await start()
            fireEvent.keyDown(document.body, { key: 'ArrowRight' })
            fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
            fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
            expect(screen.getByText('2 / 4')).toBeInTheDocument()

            // 단추에 초점을 두고 Enter를 누르고 있을 때 되풀이되는 클릭도 막음
            const held = createEvent.keyDown(screen.getByRole('button', { name: '담기' }), { key: 'Enter', repeat: true })
            fireEvent(screen.getByRole('button', { name: '담기' }), held)
            expect(held.defaultPrevented).toBe(true)
        })

        it('터치 기기와 휴대폰 폭은 첫 판단 전에 미는 방향을 알리고, 담은 곡이 없으면 조건 이름, 담으면 곡 수와 최근 커버 세 장', async () => {
            setMediaMatches(SWIPE_GUIDE, true)
            const { container } = await start(['하나', '둘', '셋', '넷', '다섯', '여섯'])
            const covers = () => [...container.querySelectorAll('.mb-dig-kept img')].map((img) => img.getAttribute('src').match(/test\/(\d)/)[1])
            expect(screen.getByText('밀어서 넘기기 · 담기')).toBeInTheDocument()
            expect(screen.getByText('내 취향')).toHaveClass('sr-only')

            press('넘기기')
            expect(screen.queryByText('밀어서 넘기기 · 담기')).toBeNull()
            expect(screen.getByText('내 취향')).not.toHaveClass('sr-only')

            ;['담기', '담기', '담기'].forEach(press)
            expect(kept()).toBe('담은 곡 3')
            expect(covers()).toEqual(['2', '3', '4'])

            // 네 번째는 가장 오래된 칸에 들어가 나머지가 밀리지 않음
            press('담기')
            expect(kept()).toBe('담은 곡 4')
            expect(covers()).toEqual(['5', '3', '4'])

            press('되돌리기')
            expect(kept()).toBe('담은 곡 3')
            expect(covers()).toEqual(['2', '3', '4'])
        })

        it('데스크톱은 단축키 안내가 따로 있어 첫 판단 전에도 조건 이름을 보임', async () => {
            await start()
            expect(screen.queryByText('밀어서 넘기기 · 담기')).toBeNull()
            expect(screen.getByText('내 취향')).not.toHaveClass('sr-only')
        })
    })
})
