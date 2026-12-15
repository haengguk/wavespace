import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { shake } from '../../utils/kick'
import InlineComposer, { PLACEHOLDER } from './InlineComposer'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../utils/kick', () => ({ kick: vi.fn(), shake: vi.fn() }))

const ME = { id: 7, username: 'listener' }
const CREATED = { id: 900, title: '새벽에 듣는 곡', content: '후렴이 좋습니다' }

const titleField = () => screen.getByRole('textbox', { name: '제목', hidden: true })
const contentField = () => screen.getByRole('textbox', { name: '본문' })
const submitButton = () => screen.getByRole('button', { name: '게시' })

function renderComposer(user = ME) {
    const onPosted = vi.fn()
    return { onPosted, ...renderWithProviders(<InlineComposer onPosted={onPosted} />, { route: '/community?sort=latest', user }) }
}

async function write(events, { title, content }) {
    await events.click(contentField())
    await waitFor(() => expect(titleField()).toHaveFocus())
    if (title) await events.type(titleField(), title)
    if (content) await events.type(contentField(), content)
}

describe('InlineComposer', () => {
    beforeEach(() => {
        api.post.mockReset()
        shake.mockClear()
    })

    it('제목이 비었거나 공백뿐이면 보내지 않고 제목 칸에서 이유를 알림', async () => {
        const { events, onPosted } = renderComposer()
        await write(events, { title: '   ', content: CREATED.content })

        await events.click(submitButton())

        expect(api.post).not.toHaveBeenCalled()
        expect(onPosted).not.toHaveBeenCalled()
        expect(shake).toHaveBeenCalledTimes(1)
        expect(titleField()).toHaveFocus()
        expect(screen.getByRole('alert')).toHaveTextContent('제목을 입력해 주세요.')
        expect(contentField()).toHaveValue(CREATED.content)
    })

    it('본문이 비어 있으면 단추가 꺼져 있고 단축키로도 보내지 않음', async () => {
        const { events } = renderComposer()
        await write(events, { title: CREATED.title })

        expect(submitButton()).toBeDisabled()
        await events.keyboard('{Control>}{Enter}{/Control}')

        expect(api.post).not.toHaveBeenCalled()
        expect(shake).not.toHaveBeenCalled()
    })

    it('게시하는 동안 다시 보내지 않고, 성공하면 두 칸을 비우고 접은 뒤 만든 글을 넘김', async () => {
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events, onPosted } = renderComposer()
        await write(events, { title: ` ${CREATED.title} `, content: ` ${CREATED.content} ` })

        await events.click(submitButton())
        expect(screen.getByRole('button', { name: '게시 중' })).toBeInTheDocument()
        fireEvent.submit(contentField().closest('form'))
        expect(api.post).toHaveBeenCalledTimes(1)
        expect(api.post).toHaveBeenCalledWith('/api/board', { title: CREATED.title, content: CREATED.content })

        finish({ data: CREATED })

        expect(await screen.findByText('글을 게시했습니다.')).toBeInTheDocument()
        expect(onPosted).toHaveBeenCalledExactlyOnceWith(CREATED)
        expect(titleField()).toHaveValue('')
        expect(contentField()).toHaveValue('')
        expect(titleField().closest('[inert]')).not.toBeNull()
    })

    it('실패하면 서버 사유를 알리고 쓴 글을 그대로 두어 다시 보낼 수 있음', async () => {
        api.post.mockRejectedValueOnce({ response: { status: 403, data: { message: '이메일 인증 뒤에 글을 쓸 수 있습니다.' } } })
        const { events, onPosted } = renderComposer()
        await write(events, CREATED)

        await events.click(submitButton())

        expect(await screen.findByText('이메일 인증 뒤에 글을 쓸 수 있습니다.')).toBeInTheDocument()
        expect(onPosted).not.toHaveBeenCalled()
        expect(titleField()).toHaveValue(CREATED.title)
        expect(contentField()).toHaveValue(CREATED.content)

        api.post.mockResolvedValueOnce({ data: CREATED })
        await events.click(submitButton())

        await waitFor(() => expect(onPosted).toHaveBeenCalledWith(CREATED))
        expect(screen.queryByText('이메일 인증 뒤에 글을 쓸 수 있습니다.')).toBeNull()
    })

    it('서버 사유가 없으면 다시 시도하라고 안내', async () => {
        api.post.mockRejectedValue(new Error('Network Error'))
        const { events } = renderComposer()
        await write(events, CREATED)

        await events.click(submitButton())

        expect(await screen.findByText('글을 게시하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    })

    it('로그인 전에는 입력칸 대신 안내 단추만 두고, 누르면 보던 주소를 기억해 로그인으로 보냄', async () => {
        const { events, getLocation } = renderComposer(null)

        expect(screen.queryByRole('textbox')).toBeNull()
        const entry = screen.getByRole('button', { name: PLACEHOLDER })
        expect(entry).toHaveAccessibleDescription('로그인하면 글을 남길 수 있습니다.')
        await events.click(entry)

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from).toMatchObject({ pathname: '/community', search: '?sort=latest' })
        expect(api.post).not.toHaveBeenCalled()
    })
})
