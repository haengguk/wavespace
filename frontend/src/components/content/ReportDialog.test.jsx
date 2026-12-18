import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import ReportDialog from './ReportDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const DUPLICATE = '이미 신고한 콘텐츠입니다.'
const conflict = () => Object.assign(new Error('Conflict'), { response: { status: 409, data: { code: 'CONFLICT', message: DUPLICATE } } })

const renderDialog = (props = {}) => {
    const onClose = vi.fn()
    const result = renderWithProviders(<ReportDialog targetType="REVIEW" targetId={7} onClose={onClose} {...props} />, { user: { id: 1, username: 'june' } })
    return { ...result, onClose }
}
const submitButton = () => screen.getByRole('button', { name: '신고하기' })

describe('ReportDialog', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('사유를 고르지 않으면 보내지 않고 알림', async () => {
        const { events } = renderDialog()

        expect(within(screen.getByRole('group', { name: '신고 사유' })).getAllByRole('radio')).toHaveLength(5)
        await events.click(submitButton())

        expect(screen.getByRole('alert')).toHaveTextContent('신고 사유를 선택해 주세요.')
        expect(api.post).not.toHaveBeenCalled()
    })

    it('아무것도 고르지 않았으면 바로 닫히고, 사유를 고른 뒤에는 확인을 거쳐 닫힘', async () => {
        const first = renderDialog()
        await first.events.click(screen.getByRole('button', { name: '취소' }))
        await waitFor(() => expect(first.onClose).toHaveBeenCalledTimes(1))
        expect(screen.queryByRole('heading', { name: '신고를 그만두시겠습니까?' })).toBeNull()
        first.unmount()

        const { events, onClose } = renderDialog()
        await events.click(screen.getByRole('radio', { name: '광고·도배' }))
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('heading', { name: '신고를 그만두시겠습니까?' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '계속 쓰기' }))
        expect(onClose).not.toHaveBeenCalled()
        expect(screen.getByRole('radio', { name: '광고·도배' })).toBeChecked()

        await events.click(screen.getByRole('button', { name: '취소' }))
        await events.click(screen.getByRole('button', { name: '버리고 닫기' }))
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    })

    it('고른 사유와 앞뒤 공백을 뺀 상세 내용을 보내고 접수됨으로 바뀌며, 닫기로 끝남', async () => {
        api.post.mockResolvedValue({})
        const { events, onClose } = renderDialog({ targetType: 'POST_COMMENT', targetId: 31 })

        await events.click(screen.getByRole('radio', { name: '광고·도배' }))
        await events.type(screen.getByLabelText('상세 내용 (선택)'), '  같은 링크를 되풀이함 ')
        await events.click(submitButton())

        expect(await screen.findByRole('heading', { name: '신고가 접수되었습니다' })).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/reports', {
            targetType: 'POST_COMMENT', targetId: 31, reason: 'SPAM', details: '같은 링크를 되풀이함',
        })
        expect(screen.queryByRole('radio')).toBeNull()

        // 접수가 끝난 뒤에는 버릴 내용이 없어 확인 없이 닫힘
        await events.click(screen.getByRole('button', { name: '닫기' }))
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    })

    it('상세 내용을 비우면 빈 글자 대신 null로 보냄', async () => {
        api.post.mockResolvedValue({})
        const { events } = renderDialog()

        await events.click(screen.getByRole('radio', { name: '기타' }))
        await events.type(screen.getByLabelText('상세 내용 (선택)'), '   ')
        await events.click(submitButton())

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/reports', expect.objectContaining({ reason: 'OTHER', details: null })))
    })

    it('보내는 동안에는 두 번 보내거나 닫을 수 없음', async () => {
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events, onClose } = renderDialog()

        await events.click(screen.getByRole('radio', { name: '욕설·혐오·괴롭힘' }))
        await events.dblClick(submitButton())
        expect(api.post).toHaveBeenCalledTimes(1)
        expect(screen.getByRole('button', { name: '취소' })).toBeDisabled()

        // Esc로 닫으려 해도 그대로
        act(() => { screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true })) })
        expect(screen.getAllByRole('dialog')).toHaveLength(1)
        expect(onClose).not.toHaveBeenCalled()

        await act(async () => finish({}))
        expect(screen.getByRole('heading', { name: '신고가 접수되었습니다' })).toBeInTheDocument()
    })

    it('이미 신고한 콘텐츠면 서버가 준 이유를 알리고 고른 내용은 그대로 둠', async () => {
        api.post.mockRejectedValue(conflict())
        const { events, onClose } = renderDialog()

        await events.click(screen.getByRole('radio', { name: '개인정보 노출·명예훼손' }))
        await events.type(screen.getByLabelText('상세 내용 (선택)'), '전화번호가 있음')
        await events.click(submitButton())

        expect(await screen.findByRole('alert')).toHaveTextContent(DUPLICATE)
        expect(screen.getByRole('radio', { name: '개인정보 노출·명예훼손' })).toBeChecked()
        expect(screen.getByLabelText('상세 내용 (선택)')).toHaveValue('전화번호가 있음')
        expect(screen.queryByRole('heading', { name: '신고가 접수되었습니다' })).toBeNull()
        expect(onClose).not.toHaveBeenCalled()
    })

    it('이유를 모르는 실패는 다시 시도하라고 알리고, 다시 보내 성공하면 접수됨으로 바뀜', async () => {
        api.post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce({})
        const { events } = renderDialog()

        await events.click(screen.getByRole('radio', { name: '기타' }))
        await events.click(submitButton())
        expect(await screen.findByRole('alert')).toHaveTextContent('신고를 접수하지 못했습니다.')

        await events.click(submitButton())
        expect(await screen.findByRole('heading', { name: '신고가 접수되었습니다' })).toBeInTheDocument()
        expect(screen.queryByRole('alert')).toBeNull()
    })
})
