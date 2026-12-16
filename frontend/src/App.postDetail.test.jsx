import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, Link } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api, { bootstrapSession } from './api/axios'
import App from './App'

vi.mock('./api/axios', () => ({
    default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
    bootstrapSession: vi.fn(),
    refreshSession: vi.fn(),
}))
// 글 상세를 보는 중에 누를 수 있는 다른 글 링크(알림 등)
vi.mock('./components/layout/Navbar', () => ({ default: () => <nav><Link to="/board/18">다른 글 알림</Link></nav> }))
vi.mock('./components/layout/MobileBottomNav', () => ({ default: () => null }))
vi.mock('./components/layout/SiteFooter', () => ({ default: () => null }))

const ME = { id: 7, username: 'june_notes' }
const post = (id, title, content) => ({
    id,
    title,
    content,
    userId: ME.id,
    username: ME.username,
    createdAt: '2026-12-01T10:00:00',
    likeCount: 0,
    liked: false,
    commentCount: 0,
})
const FIRST = post(15, '첫째 글 제목', '첫째 글 본문')
const SECOND = post(18, '둘째 글 제목', '둘째 글 본문')

let answerSecond

const openMenu = async (events, label) => {
    await events.click(await screen.findByRole('button', { name: '더 보기' }))
    await events.click(screen.getByRole('menuitem', { name: label }))
}

const openFirst = async () => {
    window.history.pushState(null, '', '/board/15')
    const events = userEvent.setup()
    render(<BrowserRouter><App /></BrowserRouter>)
    expect(await screen.findByRole('heading', { level: 1, name: FIRST.title })).toBeInTheDocument()
    return events
}

describe('글 상세에서 다른 글로 이동', () => {
    beforeEach(() => {
        bootstrapSession.mockResolvedValue({ user: ME })
        answerSecond = () => Promise.resolve({ data: SECOND })
        api.get.mockImplementation((url) => {
            if (url === '/api/board/15') return Promise.resolve({ data: FIRST })
            if (url === '/api/board/18') return answerSecond()
            return Promise.resolve({ data: { content: [], last: true, totalElements: 0 } })
        })
        api.put.mockReset()
        api.put.mockImplementation((url, body) => Promise.resolve({ data: { ...SECOND, ...body } }))
    })

    it('수정 중이던 칸을 닫고 새 글을 보여 줌', async () => {
        const events = await openFirst()
        await openMenu(events, '수정')
        expect(screen.getByLabelText('제목')).toHaveValue(FIRST.title)

        await events.click(screen.getByRole('link', { name: '다른 글 알림' }))

        expect(await screen.findByRole('heading', { level: 1, name: SECOND.title })).toBeInTheDocument()
        expect(screen.queryByLabelText('제목')).toBeNull()
        expect(screen.queryByText(FIRST.content)).toBeNull()
    })

    it('고친 내용을 버리고 나간 뒤 새 글을 수정하면 새 글의 내용에서 시작해 저장', async () => {
        const events = await openFirst()
        await openMenu(events, '수정')
        await events.type(screen.getByLabelText('본문'), ' 고침')

        await events.click(screen.getByRole('link', { name: '다른 글 알림' }))
        await events.click(await screen.findByRole('button', { name: '저장하지 않고 나가기' }))
        expect(await screen.findByRole('heading', { level: 1, name: SECOND.title })).toBeInTheDocument()
        expect(screen.queryByLabelText('본문')).toBeNull()

        await openMenu(events, '수정')
        expect(screen.getByLabelText('제목')).toHaveValue(SECOND.title)
        expect(screen.getByLabelText('본문')).toHaveValue(SECOND.content)
        await events.click(screen.getByRole('button', { name: '변경 저장' }))
        await waitFor(() => expect(api.put).toHaveBeenCalledExactlyOnceWith('/api/board/18', { title: SECOND.title, content: SECOND.content }))
    })

    it.each([
        [404, '게시글을 찾을 수 없습니다'],
        [500, '게시글을 불러오지 못했습니다'],
    ])('새 글이 %d이면 앞 글과 수정·삭제 메뉴를 남기지 않음', async (status, heading) => {
        answerSecond = () => Promise.reject(Object.assign(new Error(String(status)), { response: { status } }))
        const events = await openFirst()

        await events.click(screen.getByRole('link', { name: '다른 글 알림' }))

        expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
        expect(screen.queryByText(FIRST.title)).toBeNull()
        expect(screen.queryByText(FIRST.content)).toBeNull()
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })
})
