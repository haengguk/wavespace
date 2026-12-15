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
        expect(within(dialog).getByText('최애에 추가할 앨범이나 곡을 찾아 주세요')).toBeInTheDocument()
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
