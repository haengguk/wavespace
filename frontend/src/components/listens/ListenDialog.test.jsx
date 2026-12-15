import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import { todayIso } from '../../utils/listenDate'
import ListenDialog from './ListenDialog'

vi.mock('../../api/axios', () => ({ default: { post: vi.fn(), put: vi.fn() } }))

const renderDialog = (props = {}) => {
    const onSaved = vi.fn()
    const onClose = vi.fn()
    const view = renderWithProviders(
        <ListenDialog type="SONG" itunesId={101} targetTitle="밤편지" onSaved={onSaved} onClose={onClose} {...props} />,
    )
    return { ...view, onSaved, onClose }
}

const save = () => screen.getByRole('button', { name: '저장' })

describe('ListenDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        api.post.mockReset()
        api.put.mockReset()
    })

    it('새 기록은 오늘 날짜로 시작하고, 저장하면 결과를 넘긴 뒤 저절로 닫힘', async () => {
        const result = { id: 7, removedFromListenLater: true }
        api.post.mockResolvedValue({ data: result })
        const { events, onSaved, onClose } = renderDialog()

        await events.click(screen.getByRole('checkbox', { name: '다시 들음' }))
        await events.click(save())

        expect(api.post).toHaveBeenCalledWith('/api/listens', { type: 'SONG', itunesId: 101, listenedOn: todayIso(), relisten: true })
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith(result))
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    })

    it('기존 기록은 저장된 날짜와 다시 들음에서 시작해 그 기록만 바꿈', async () => {
        api.put.mockResolvedValue({ data: { id: 5 } })
        const { events, onSaved } = renderDialog({ listen: { id: 5, listenedOn: '2026-11-30', relisten: true } })

        expect(screen.getByRole('heading', { name: '들은 날 바꾸기' })).toBeInTheDocument()
        expect(screen.getByRole('checkbox', { name: '다시 들음' })).toBeChecked()
        await events.click(screen.getByRole('checkbox', { name: '다시 들음' }))
        await events.click(save())

        expect(api.put).toHaveBeenCalledWith('/api/listens/5', { listenedOn: '2026-11-30', relisten: false })
        expect(api.post).not.toHaveBeenCalled()
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 5 }))
    })

    it.each([
        ['오늘 이후', '2999-01-01', '오늘 이후 날짜는 기록할 수 없습니다.'],
        ['1900년 이전', '1899-12-31', '1900년 이후 날짜만 기록할 수 있습니다.'],
    ])('기록할 수 없는 날짜(%s)는 보내지 않고 이유를 알림', async (_, listenedOn, message) => {
        const { events, onSaved } = renderDialog({ listen: { id: 5, listenedOn, relisten: false } })

        await events.click(save())

        expect(screen.getByText(message)).toBeInTheDocument()
        expect(api.put).not.toHaveBeenCalled()
        expect(onSaved).not.toHaveBeenCalled()
    })

    it.each([
        ['서버가 이유를 주면 그 문구', { response: { data: { message: '같은 날 기록이 이미 있습니다.' } } }, '같은 날 기록이 이미 있습니다.'],
        ['이유를 모르면 기본 문구', new Error('network'), '들은 기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
    ])('저장하지 못하면 창을 연 채 알리고 다시 저장할 수 있음: %s', async (_, failure, message) => {
        api.post.mockRejectedValueOnce(failure).mockResolvedValueOnce({ data: { id: 8 } })
        const { events, onSaved, onClose } = renderDialog()

        await events.click(save())

        expect(await screen.findByText(message)).toBeInTheDocument()
        expect(onSaved).not.toHaveBeenCalled()
        expect(onClose).not.toHaveBeenCalled()

        // 단추 문구가 '저장 중'에서 되돌아오는 전환이 끝난 뒤
        await events.click(await screen.findByRole('button', { name: '저장' }))
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 8 }))
        expect(screen.queryByText(message)).not.toBeInTheDocument()
    })

    it('보내는 동안에는 두 번 보내거나 닫을 수 없음', async () => {
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events, onClose, onSaved } = renderDialog()

        await events.click(save())

        expect(screen.getByRole('button', { name: '저장 중' })).toBeDisabled()
        expect(screen.getByRole('button', { name: '취소' })).toBeDisabled()
        screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))
        expect(onClose).not.toHaveBeenCalled()
        expect(api.post).toHaveBeenCalledTimes(1)

        finish({ data: { id: 7 } })
        await waitFor(() => expect(onSaved).toHaveBeenCalled())
    })
})
