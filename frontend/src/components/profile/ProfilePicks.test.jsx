import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import ProfilePicks from './ProfilePicks'
import useProfilePicks from './useProfilePicks'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn() } }))

const PICKS = [
    { position: 1, type: 'ALBUM', itunesId: 101, title: 'Parachutes', artist: 'Coldplay', imageUrl: null },
    { position: 2, type: 'SONG', itunesId: 202, title: 'Yellow', artist: 'Coldplay', imageUrl: null },
]

// 화면(내 프로필·다른 회원 프로필)이 맡는 조회까지 함께
function Picks({ userId, editable }) {
    const picks = useProfilePicks(userId)
    return (
        <>
            <output>{picks.cover ?? '커버 없음'}</output>
            <ProfilePicks picks={picks} editable={editable} />
        </>
    )
}

describe('ProfilePicks 편집 모드 토글', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: PICKS })
    })

    it('본인 프로필 기본 상태에서는 편집 컨트롤을 숨기고 편집 단추로 토글함', async () => {
        const { events } = renderWithProviders(<Picks userId={1} editable />)

        expect(await screen.findByText('Parachutes')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Parachutes 바꾸기' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'Parachutes 빼기' })).toBeNull()

        // 이름(편집↔완료)이 상태를 알리므로 눌림 상태를 겹쳐 알리지 않음
        expect(screen.getByRole('button', { name: '편집' })).not.toHaveAttribute('aria-pressed')
        await events.click(screen.getByRole('button', { name: '편집' }))
        expect(screen.getByRole('button', { name: '완료' })).not.toHaveAttribute('aria-pressed')
        expect(screen.getByRole('button', { name: 'Parachutes 바꾸기' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Parachutes 빼기' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Parachutes 편집 옵션 열기' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '완료' }))
        expect(screen.getByRole('button', { name: '편집' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Parachutes 바꾸기' })).toBeNull()
    })

    it('고르기 창 제목은 누른 단추와 같은 말로 추가·바꾸기를 구분', async () => {
        const { events } = renderWithProviders(<Picks userId={1} editable />)

        await events.click(await screen.findByRole('button', { name: '3번째 최애 추가' }))
        const dialog = screen.getByRole('dialog', { name: '3번째 최애 추가' })
        expect(within(dialog).getByText('최애에 추가할 곡이나 앨범을 찾아 주세요')).toBeInTheDocument()
        await events.click(within(dialog).getByRole('button', { name: '닫기' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        await events.click(screen.getByRole('button', { name: '편집' }))
        await events.click(screen.getByRole('button', { name: 'Parachutes 바꾸기' }))
        expect(screen.getByRole('dialog', { name: '1번째 최애 바꾸기' })).toBeInTheDocument()
    })

    it('다른 회원 프로필에서는 편집 단추를 노출하지 않음', async () => {
        renderWithProviders(<Picks userId={2} />)

        expect(await screen.findByText('Parachutes')).toBeInTheDocument()
        expect(screen.getByText('Coldplay · 앨범')).toBeInTheDocument()
        expect(screen.getByText('Coldplay · 곡')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '편집' })).toBeNull()
    })
})

describe('빈 최애 안내', () => {
    const NOTE = '인생 곡과 앨범을 네 개까지 골라 주세요. 첫 번째 커버 색으로 프로필이 물듭니다.'
    const saved = (url, body) => Promise.resolve({ data: body.map((pick) => ({ title: 'Parachutes', artist: 'Coldplay', imageUrl: null, ...pick })) })

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.put.mockImplementation(saved)
    })

    const removeLast = async (events) => {
        await events.click(await screen.findByRole('button', { name: '편집' }))
        await events.click(screen.getByRole('button', { name: 'Yellow 빼기' }))
    }

    it('내 프로필에서 네 칸이 모두 비면 안내 타일 하나만 두고, 추가는 첫 칸을 고르는 창을 엶', async () => {
        api.get.mockResolvedValue({ data: [] })
        const { events } = renderWithProviders(<Picks userId={1} editable />)

        const add = await screen.findByRole('button', { name: '최애 추가' })
        expect(screen.getAllByText(NOTE)).toHaveLength(1)
        expect(screen.queryAllByRole('listitem')).toHaveLength(0)
        expect(screen.queryByRole('button', { name: '편집' })).toBeNull()

        await events.click(add)
        expect(screen.getByRole('dialog', { name: '1번째 최애 추가' })).toBeInTheDocument()
    })

    it('하나라도 채우면 네 칸과 설명 한 줄, 다 채우면 설명을 뺌', async () => {
        api.get.mockResolvedValue({ data: PICKS })
        const partial = renderWithProviders(<Picks userId={1} editable />)
        expect(await screen.findByText('Parachutes')).toBeInTheDocument()
        expect(screen.getAllByText(NOTE)).toHaveLength(1)
        expect(screen.getAllByRole('listitem')).toHaveLength(4)
        expect(screen.getByRole('button', { name: '3번째 최애 추가' })).toBeInTheDocument()
        partial.unmount()

        api.get.mockResolvedValue({ data: [...PICKS, { ...PICKS[0], position: 3, itunesId: 303, title: 'X&Y' }, { ...PICKS[1], position: 4, itunesId: 404, title: 'Fix You' }] })
        renderWithProviders(<Picks userId={1} editable />)
        expect(await screen.findByText('Fix You')).toBeInTheDocument()
        expect(screen.queryByText(NOTE)).toBeNull()
    })

    it('다른 회원 프로필에는 설명도 빈 안내도 보이지 않음', async () => {
        api.get.mockResolvedValue({ data: PICKS })
        const other = renderWithProviders(<Picks userId={2} />)
        expect(await screen.findByText('Parachutes')).toBeInTheDocument()
        expect(screen.queryByText(NOTE)).toBeNull()
        other.unmount()

        api.get.mockResolvedValue({ data: [] })
        renderWithProviders(<Picks userId={2} />)
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
        expect(screen.queryByRole('region', { name: '최애' })).toBeNull()
    })

    it('마지막 하나를 빼면 안내 타일의 추가 단추로, 되돌리면 그 칸으로 초점 이동', async () => {
        api.get.mockResolvedValue({ data: [PICKS[1]] })
        const { events } = renderWithProviders(<Picks userId={1} editable />)
        await removeLast(events)

        await waitFor(() => expect(screen.getByRole('button', { name: '최애 추가' })).toHaveFocus())
        expect(screen.queryByRole('button', { name: '완료' })).toBeNull()

        await events.click(await screen.findByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(screen.getByRole('link', { name: /^2번째 최애/ })).toHaveFocus())
        expect(screen.getByRole('button', { name: '편집' })).toBeInTheDocument()
    })

    it('마지막 하나를 빼지 못하면 편집 상태와 빼기 단추로 되돌아옴', async () => {
        api.get.mockResolvedValue({ data: [PICKS[1]] })
        api.put.mockRejectedValue(new Error('network'))
        const { events } = renderWithProviders(<Picks userId={1} editable />)
        await removeLast(events)

        await waitFor(() => expect(screen.getByRole('button', { name: 'Yellow 빼기' })).toHaveFocus())
        expect(screen.getByRole('button', { name: '완료' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '최애 추가' })).toBeNull()
    })
})

describe('휴대폰 편집 시트', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.put.mockImplementation((url, body) => Promise.resolve({ data: body.map((pick) => ({ ...PICKS[1], ...pick })) }))
    })

    it('휴대폰 시트에서 뺀 뒤 되돌려도 시트가 다시 열리지 않음', async () => {
        // 브라우저는 닫힘 이벤트를 한 박자 늦게 보냄. 그 전에 시트가 사라지는 순서 재현
        const close = vi.spyOn(window.HTMLDialogElement.prototype, 'close').mockImplementation(function closeLater() {
            this.removeAttribute('open')
            setTimeout(() => this.dispatchEvent(new Event('close')))
        })
        api.get.mockResolvedValue({ data: [PICKS[1]] })
        const { events } = renderWithProviders(<Picks userId={1} editable />)
        await events.click(await screen.findByRole('button', { name: '편집' }))
        await events.click(screen.getByRole('button', { name: 'Yellow 편집 옵션 열기' }))
        await events.click(within(screen.getByRole('dialog', { name: 'Yellow' })).getByRole('button', { name: '최애에서 빼기' }))

        await events.click(await screen.findByRole('button', { name: '되돌리기' }))
        expect(await screen.findByRole('link', { name: /^2번째 최애/ })).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).toBeNull()
        close.mockRestore()
    })
})

describe('프로필 머리 커버', () => {
    const FIRST = 'https://example.test/parachutes.jpg'
    const SECOND = 'https://example.test/yellow.jpg'

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.get.mockResolvedValue({ data: [{ ...PICKS[0], imageUrl: FIRST }, { ...PICKS[1], imageUrl: SECOND }] })
    })

    it('첫 최애의 커버를 쓰고 순서를 바꾸면 따라 바뀜', async () => {
        api.put.mockImplementation((url, body) => Promise.resolve({
            data: body.map((pick) => ({ ...PICKS.find((item) => item.itunesId === pick.itunesId), ...pick, imageUrl: pick.itunesId === 101 ? FIRST : SECOND })),
        }))
        const { events } = renderWithProviders(<Picks userId={1} editable />)
        expect(await screen.findByText(FIRST)).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '편집' }))
        await events.click(screen.getByRole('button', { name: 'Yellow 앞으로 옮기기' }))

        expect(await screen.findByText(SECOND)).toBeInTheDocument()
    })

    it('다시 열면 받기 전까지 지난번 커버로 시작', async () => {
        renderWithProviders(<Picks userId={1} />).unmount()
        const first = renderWithProviders(<Picks userId={1} />)
        expect(await screen.findByText(FIRST)).toBeInTheDocument()
        first.unmount()

        api.get.mockReturnValue(new Promise(() => {}))
        renderWithProviders(<Picks userId={1} />)
        expect(screen.getByText(FIRST)).toBeInTheDocument()
    })
})
