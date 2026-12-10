import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import PostWritePage from './PostWritePage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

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
})
