import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { setMediaMatches } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import PostWritePage from './PostWritePage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
// 빈 칸을 흔드는 Web Animations는 jsdom에 없음
vi.mock('../utils/kick', () => ({ kick: vi.fn() }))

describe('PostWritePage', () => {
    // 상단 작성 바와 하단 도구줄이 Tab 초점을 가리지 않도록 index.css가 그 높이만큼 스크롤 여백 추가
    it('상단 작성 바와 하단 도구줄에 스크롤 여백 표시를 둠', () => {
        renderWithProviders(<PostWritePage />, { route: '/board/write', user: { id: 1, username: 'writer' } })

        const bar = screen.getByRole('heading', { level: 1, name: '새 글' }).closest('[data-scroll-inset]')
        expect(bar).toHaveAttribute('data-scroll-inset', 'write-bar')
        expect(bar).toHaveClass('sticky', 'top-16')

        const tools = screen.getByRole('button', { name: '곡 첨부' }).closest('[data-scroll-inset]')
        expect(tools).toHaveAttribute('data-scroll-inset', 'write-tools')
        expect(tools).toHaveClass('sticky', 'py-2', 'border-t')
    })

    it('높이 500px 이하에서는 도구줄 고정을 풀고 그 높이만큼의 스크롤 여백도 뺌', () => {
        setMediaMatches('(max-height: 500px)', true)
        renderWithProviders(<PostWritePage />, { route: '/board/write', user: { id: 1, username: 'writer' } })

        expect(screen.getByRole('button', { name: '곡 첨부' }).closest('[data-scroll-inset]')).toBeNull()
        expect(document.querySelector('[class~="[@media(max-height:500px)]:static"]')).toContainElement(screen.getByRole('button', { name: '곡 첨부' }))
        expect(screen.getByRole('heading', { level: 1, name: '새 글' }).closest('[data-scroll-inset]')).toHaveAttribute('data-scroll-inset', 'write-bar')
    })
})

describe('PostWritePage 쓰는 영역', () => {
    const SONG = { trackId: 1525933490, trackName: 'Wonderwall (Remastered)', artistName: 'Oasis', artworkUrl100: null }
    const renderWrite = (state) => renderWithProviders(<PostWritePage />, {
        route: { pathname: '/board/write', state },
        user: { id: 1, username: 'writer' },
    })

    it('제목은 여러 줄로 늘어나는 칸이고 Enter는 줄바꿈 대신 본문으로', async () => {
        const { events } = renderWrite()
        const title = screen.getByRole('textbox', { name: '제목' })

        await events.type(title, '출근길 플레이리스트{Enter}')

        expect(title.tagName).toBe('TEXTAREA')
        expect(title).toHaveValue('출근길 플레이리스트')
        expect(screen.getByRole('textbox', { name: '본문' })).toHaveFocus()
    })

    it('곡 상세에서 붙여 온 곡은 테두리 없는 곡 줄로 보이고 빼기를 누르면 사라짐', async () => {
        const { events } = renderWrite({ song: SONG })
        const attached = screen.getByRole('group', { name: '첨부한 곡' })

        expect(attached).toHaveTextContent('Wonderwall (Remastered)')
        expect(attached).toHaveTextContent('Oasis · 곡')
        expect(attached).not.toHaveClass('border')
        expect(screen.getByRole('button', { name: '첨부한 곡 Wonderwall (Remastered) 빼기' })).toHaveClass('h-8', 'w-8', 'rounded-full')
        await events.click(screen.getByRole('button', { name: '첨부한 곡 Wonderwall (Remastered) 빼기' }))

        expect(screen.queryByRole('group', { name: '첨부한 곡' })).toBeNull()
        expect(screen.getByRole('button', { name: '곡 첨부' })).toBeInTheDocument()
    })

    it('비운 채 게시하면 제목부터 알리고 그 칸으로 초점을 옮김', async () => {
        const { events } = renderWrite()

        expect(screen.getAllByRole('button', { name: '게시' })).toHaveLength(1)
        await events.click(screen.getByRole('button', { name: '게시' }))

        expect(screen.getByText('제목을 입력해 주세요.')).toBeInTheDocument()
        expect(screen.getByText('본문을 입력해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('textbox', { name: '제목' })).toHaveFocus()
    })
})
