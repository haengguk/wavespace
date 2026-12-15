import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import UsernameChangeDialog from './UsernameChangeDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn() } }))

const renderDialog = () => {
    const onChanged = vi.fn()
    const onClose = vi.fn()
    const view = renderWithProviders(
        <UsernameChangeDialog username="파도" onChanged={onChanged} onClose={onClose} />,
        { user: { id: 1, username: '파도' } },
    )
    return { ...view, onChanged, onClose, input: screen.getByLabelText('새 사용자 이름') }
}

const rename = async ({ events, input }, name) => {
    await events.clear(input)
    await events.type(input, name)
    await events.click(screen.getByRole('button', { name: '바꾸기' }))
}

describe('UsernameChangeDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        api.get.mockReset().mockResolvedValue({ data: { available: true } })
        api.put.mockReset()
    })

    it('바꾸면 서버 값으로 화면과 상단 메뉴를 갱신하고 닫음', async () => {
        const updated = { username: '새파도', usernameChangeableAt: '2026-12-29T10:00:00' }
        api.put.mockResolvedValue({ data: updated })
        const view = renderDialog()

        await rename(view, '새파도')

        expect(api.put).toHaveBeenCalledWith('/api/users/me/username', { username: '새파도' })
        await waitFor(() => expect(view.onChanged).toHaveBeenCalledWith(updated))
        expect(view.auth.updateUser).toHaveBeenCalledWith({ username: '새파도' })
        expect(screen.getByText('사용자 이름을 변경했습니다.')).toBeInTheDocument()
        expect(view.onClose).toHaveBeenCalledTimes(1)
    })

    it('이미 쓰는 이름이면 확인 결과를 알리고 요청을 보내지 않음', async () => {
        api.get.mockResolvedValue({ data: { available: false, message: '이미 사용 중인 사용자 이름입니다.' } })
        const view = renderDialog()
        await view.events.clear(view.input)
        await view.events.type(view.input, '먼저쓴이')

        expect(await screen.findByText('이미 사용 중인 사용자 이름입니다.')).toBeInTheDocument()
        await view.events.click(screen.getByRole('button', { name: '바꾸기' }))

        expect(api.put).not.toHaveBeenCalled()
        expect(view.input).toHaveFocus()
        expect(view.input).toBeInvalid()
    })

    it.each([
        ['그 사이 다른 회원이 가져간 이름', { status: 409, data: { message: '이미 사용 중인 사용자 이름입니다.' } }, '이미 사용 중인 사용자 이름입니다.'],
        ['14일 제한', { status: 400, data: { message: '사용자 이름은 14일에 한 번만 바꿀 수 있습니다.' } }, '사용자 이름은 14일에 한 번만 바꿀 수 있습니다.'],
        ['요청 횟수 제한', { status: 429, headers: { 'retry-after': '180' }, data: {} }, '사용자 이름 변경 시도가 너무 많습니다. 3분 뒤에 다시 시도해 주세요.'],
        ['이유를 모르는 실패', { status: 500, data: {} }, '사용자 이름을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.'],
    ])('서버가 거절하면(%s) 창을 연 채 입력칸 아래에 알리고 다시 누를 수 있음', async (_, response, message) => {
        api.put.mockRejectedValue({ response })
        const view = renderDialog()

        await rename(view, '새파도')

        expect(await screen.findByText(message)).toBeInTheDocument()
        expect(view.input).toHaveFocus()
        expect(view.onChanged).not.toHaveBeenCalled()
        expect(view.onClose).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: '바꾸기' })).toBeEnabled()
    })
})
