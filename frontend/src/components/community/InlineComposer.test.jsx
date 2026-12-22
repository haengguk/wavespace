import { createRef } from 'react'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { shake } from '../../utils/kick'
import InlineComposer, { PLACEHOLDER, PROMPT } from './InlineComposer'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../utils/kick', () => ({ kick: vi.fn(), shake: vi.fn() }))

const ME = { id: 7, username: 'listener' }
const CREATED = { id: 900, title: '새벽에 듣는 곡', content: '후렴이 좋습니다' }

const titleField = () => screen.getByRole('textbox', { name: '제목', hidden: true })
const contentField = () => screen.getByRole('textbox', { name: '본문' })
const submitButton = () => screen.getByRole('button', { name: '올리기' })
const writeButton = () => screen.getByRole('button', { name: '글쓰기' })
const attachFirstButton = () => screen.getByRole('button', { name: '곡 첨부하고 글쓰기' })
const isOpen = () => titleField().closest('[inert]') === null
const SONG = { trackId: 1440843974, trackName: 'Hotline Bling', artistName: 'Drake', artworkUrl100: null }

function renderComposer(user = ME) {
    const onPosted = vi.fn()
    const onClosed = vi.fn()
    const ref = createRef()
    return { onPosted, onClosed, ref, ...renderWithProviders(<InlineComposer ref={ref} onPosted={onPosted} onClosed={onClosed} />, { route: '/community?sort=latest', user }) }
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

    it('접혀 있을 때는 올리기 대신 곡 첨부와 글쓰기를 두고, 펼치면 빈 글이어도 올리기가 켜짐', async () => {
        const { events } = renderComposer()
        expect(screen.getAllByText('올리기').every((node) => node.closest('[inert]'))).toBe(true)
        expect(attachFirstButton()).toBeEnabled()
        expect(writeButton()).toBeEnabled()

        await write(events, {})

        expect(submitButton()).toBeEnabled()
        expect(screen.queryByRole('button', { name: '곡 첨부하고 글쓰기' })).toBeNull()
        expect(screen.queryByRole('button', { name: '글쓰기' })).toBeNull()
    })

    it('접힌 줄의 글쓰기는 초점만으로 펼치지 않고, 누르면 펼치며 제목으로 감', async () => {
        const { events } = renderComposer()
        writeButton().focus()
        expect(isOpen()).toBe(false)

        await events.click(writeButton())

        expect(isOpen()).toBe(true)
        expect(titleField()).toHaveFocus()
    })

    it('휴대폰에서는 접힌 줄을 숨기고, 바깥 글쓰기 단추가 펼치면 그 순간 제목에 초점', () => {
        const { ref } = renderComposer()
        const form = contentField().closest('form')
        expect(form).toHaveClass('hidden', 'md:block')

        act(() => ref.current.open())

        expect(form).not.toHaveClass('hidden')
        expect(titleField()).toHaveFocus()
    })

    it('취소하거나 올려서 접히면 바깥에 알려 초점을 돌려줄 수 있음', async () => {
        api.post.mockResolvedValue({ data: CREATED })
        const { events, onClosed } = renderComposer()
        await write(events, { title: CREATED.title })
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(isOpen()).toBe(false)
        expect(titleField()).toHaveValue('')
        expect(onClosed).toHaveBeenCalledTimes(1)

        await write(events, CREATED)
        await events.click(submitButton())
        await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(2))
    })

    it('아바타나 여백을 눌러도 펼쳐지고, 펼친 뒤 여백을 눌러도 접히지 않음', async () => {
        const { events } = renderComposer()
        const form = contentField().closest('form')

        await events.click(form)
        await waitFor(() => expect(titleField()).toHaveFocus())
        await events.click(form)

        expect(isOpen()).toBe(true)
        expect(titleField()).toHaveFocus()
    })

    it('눌러서 쓰는 동안은 초점 테두리를 감추는 표식을 두고, 키보드로 옮기면 걷어 냄', async () => {
        const { events } = renderComposer()
        const form = contentField().closest('form')
        await write(events, { title: CREATED.title })
        expect(form).toHaveAttribute('data-pointer-focus')

        await events.keyboard('{Tab}')

        expect(contentField()).toHaveFocus()
        expect(form).not.toHaveAttribute('data-pointer-focus')
    })

    it.each([
        ['단추', (events) => events.click(submitButton())],
        ['단축키', (events) => events.keyboard('{Control>}{Enter}{/Control}')],
    ])('본문이 비었거나 공백뿐이면 %s로도 보내지 않고 본문 칸에서 이유를 알림', async (_, send) => {
        const { events } = renderComposer()
        await write(events, { title: CREATED.title, content: '  ' })

        await send(events)

        expect(api.post).not.toHaveBeenCalled()
        expect(shake).not.toHaveBeenCalled()
        expect(contentField()).toHaveFocus()
        expect(contentField()).toHaveAttribute('placeholder', '본문을 입력해 주세요')
        expect(contentField()).toHaveValue('')
        expect(contentField()).toBeInvalid()
        expect(contentField()).toHaveAccessibleDescription('본문을 입력해 주세요.')
        expect(screen.getByRole('alert')).toHaveTextContent('본문을 입력해 주세요.')
        expect(titleField()).toHaveValue(CREATED.title)

        await events.type(contentField(), '후')
        expect(screen.queryByRole('alert')).toBeNull()
        expect(contentField()).toBeValid()
    })

    it('본문을 쓰기 전에 제목에서 Enter를 누르면 안내 없이 본문으로 이동', async () => {
        const { events } = renderComposer()
        await write(events, { title: CREATED.title })

        await events.keyboard('{Enter}')

        expect(contentField()).toHaveFocus()
        expect(screen.queryByRole('alert')).toBeNull()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('둘 다 비었으면 두 칸 모두 알리고 초점은 제목으로 옮김', async () => {
        const { events } = renderComposer()
        await write(events, {})

        await events.click(submitButton())

        expect(api.post).not.toHaveBeenCalled()
        expect(titleField()).toHaveFocus()
        expect(screen.getAllByRole('alert').map((node) => node.textContent)).toEqual(['제목을 입력해 주세요.', '본문을 입력해 주세요.'])
    })

    it('빈 채로 빠져나가 접으면 다시 펼쳤을 때 이전 안내를 남기지 않음', async () => {
        const { events } = renderComposer()
        await write(events, {})
        await events.click(submitButton())

        await events.click(document.body)
        expect(titleField().closest('[inert]')).not.toBeNull()
        await write(events, {})

        expect(screen.queryByRole('alert')).toBeNull()
        expect(contentField()).toHaveAttribute('placeholder', PLACEHOLDER)
    })

    it('올리는 동안 다시 보내지 않고, 성공하면 두 칸을 비우고 접은 뒤 만든 글을 넘김', async () => {
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events, onPosted } = renderComposer()
        await write(events, { title: ` ${CREATED.title} `, content: ` ${CREATED.content} ` })

        await events.click(submitButton())
        expect(screen.getByRole('button', { name: '올리는 중' })).toBeInTheDocument()
        fireEvent.submit(contentField().closest('form'))
        expect(api.post).toHaveBeenCalledTimes(1)
        expect(api.post).toHaveBeenCalledWith('/api/board', { title: CREATED.title, content: CREATED.content })

        finish({ data: CREATED })

        expect(await screen.findByText('글을 올렸습니다.')).toBeInTheDocument()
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

        expect(await screen.findByText('글을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    })

    it('로그인 전에는 입력칸 대신 안내 단추만 두고, 누르면 보던 주소를 기억해 로그인으로 보냄', async () => {
        const { events, getLocation } = renderComposer(null)

        expect(screen.queryByRole('textbox')).toBeNull()
        const entry = screen.getByRole('button', { name: PROMPT })
        expect(entry).toHaveAccessibleDescription('로그인하면 글을 남길 수 있습니다.')
        await events.click(entry)

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from).toMatchObject({ pathname: '/community', search: '?sort=latest' })
        expect(api.post).not.toHaveBeenCalled()
    })

    it.each([
        ['곡 첨부', ({ events }) => events.click(attachFirstButton())],
        ['글쓰기', ({ events }) => events.click(writeButton())],
        ['바깥 글쓰기 단추', ({ ref }) => act(() => ref.current.open())],
    ])('로그인 전에는 %s도 로그인으로 보냄', async (_, press) => {
        const { getLocation, ...rest } = renderComposer(null)

        expect(attachFirstButton()).toHaveAccessibleDescription('로그인하면 글을 남길 수 있습니다.')
        await press(rest)

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from).toMatchObject({ pathname: '/community', search: '?sort=latest' })
    })

    describe('공지', () => {
        const ADMIN = { ...ME, role: 'ADMIN' }
        const noticeToggle = () => screen.queryByRole('button', { name: '공지로 올리기' })

        it('일반 회원에게는 공지 단추가 없음', async () => {
            const { events } = renderComposer({ ...ME, role: 'USER' })
            await write(events, {})

            expect(isOpen()).toBe(true)
            expect(noticeToggle()).toBeNull()
        })

        it('관리자가 켜면 올리기가 공지 올리기로 바뀌고, 공지로 보낸 뒤 다시 꺼진 상태로 시작', async () => {
            const created = { ...CREATED, notice: true }
            api.post.mockResolvedValue({ data: created })
            const { events, onPosted } = renderComposer(ADMIN)
            await write(events, CREATED)
            expect(noticeToggle()).toHaveAttribute('aria-pressed', 'false')

            await events.click(noticeToggle())
            expect(noticeToggle()).toHaveAttribute('aria-pressed', 'true')
            expect(screen.queryByRole('button', { name: '올리기' })).toBeNull()
            await events.click(screen.getByRole('button', { name: '공지 올리기' }))

            expect(api.post).toHaveBeenCalledWith('/api/board', { title: CREATED.title, content: CREATED.content, notice: true })
            expect(await screen.findByText('공지를 올렸습니다.')).toBeInTheDocument()
            expect(onPosted).toHaveBeenCalledWith(created)
            await write(events, {})
            expect(noticeToggle()).toHaveAttribute('aria-pressed', 'false')
        })

        it('껐다가 올리면 보통 글로 보냄', async () => {
            api.post.mockResolvedValue({ data: CREATED })
            const { events } = renderComposer(ADMIN)
            await write(events, CREATED)
            await events.click(noticeToggle())
            await events.click(noticeToggle())

            await events.click(submitButton())

            expect(api.post.mock.calls[0][1]).not.toHaveProperty('notice')
        })

        it('공지가 다 차서 거절되면 이유를 알리고 쓴 글과 공지 선택을 그대로 둠', async () => {
            const message = '공지는 최대 3개까지 올릴 수 있습니다. 기존 공지를 먼저 내려 주세요.'
            api.post.mockRejectedValue({ response: { status: 400, data: { message } } })
            const { events } = renderComposer(ADMIN)
            await write(events, CREATED)
            await events.click(noticeToggle())

            await events.click(screen.getByRole('button', { name: '공지 올리기' }))

            expect(await screen.findByText(message)).toBeInTheDocument()
            expect(titleField()).toHaveValue(CREATED.title)
            expect(noticeToggle()).toHaveAttribute('aria-pressed', 'true')
        })
    })

    describe('접힌 줄의 곡 첨부', () => {
        beforeEach(() => {
            api.get.mockReset()
            api.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/music/search' ? [SONG] : { content: [] } }))
        })

        it('초점만으로는 펼치지 않고, 누르면 펼치면서 곡 찾기 창을 엶', async () => {
            const { events } = renderComposer()
            attachFirstButton().focus()
            expect(isOpen()).toBe(false)

            await events.click(attachFirstButton())

            expect(isOpen()).toBe(true)
            expect(screen.getByRole('dialog', { name: '첨부할 곡 찾기' })).toBeInTheDocument()
        })

        it('고르지 않고 닫으면 돌아갈 단추가 없어 제목 칸으로 초점을 옮김', async () => {
            const { events } = renderComposer()
            await events.click(attachFirstButton())

            await events.click(screen.getByRole('button', { name: '닫기' }))

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(isOpen()).toBe(true)
            expect(titleField()).toHaveFocus()
        })

        it('고른 곡을 붙여 제목부터 이어 쓰고, 그 곡과 함께 올림', async () => {
            api.post.mockResolvedValue({ data: CREATED })
            const { events } = renderComposer()
            await events.click(attachFirstButton())
            await events.type(screen.getByRole('textbox', { name: '곡 검색' }), 'hotline')
            await events.click(await screen.findByRole('button', { name: /Hotline Bling/ }))

            expect(screen.queryByRole('dialog')).toBeNull()
            expect(titleField()).toHaveFocus()
            expect(screen.getByRole('button', { name: '곡 바꾸기' })).toBeInTheDocument()
            await events.type(titleField(), CREATED.title)
            await events.type(contentField(), CREATED.content)
            await events.click(submitButton())

            expect(api.post).toHaveBeenCalledWith('/api/board', expect.objectContaining({ title: CREATED.title, itunesTrackId: SONG.trackId, songTitle: SONG.trackName, songArtist: SONG.artistName }))
            await waitFor(() => expect(isOpen()).toBe(false))
            expect(screen.queryByText('Hotline Bling')).toBeNull()
        })

        it('첨부한 곡을 빼면 다시 곡 첨부로 돌아가고 펼친 채로 남음', async () => {
            const { events } = renderComposer()
            await events.click(attachFirstButton())
            await events.type(screen.getByRole('textbox', { name: '곡 검색' }), 'hotline')
            await events.click(await screen.findByRole('button', { name: /Hotline Bling/ }))

            await events.click(screen.getByRole('button', { name: '첨부한 곡 빼기' }))

            expect(screen.queryByText('Hotline Bling')).toBeNull()
            expect(screen.getByRole('button', { name: '곡 첨부' })).toBeInTheDocument()
            expect(isOpen()).toBe(true)
        })
    })
})
