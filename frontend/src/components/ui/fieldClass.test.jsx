import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import UsernameField from '../auth/UsernameField'
import CommentSection from '../content/CommentSection'
import { FIELD_CLASS, SOFT_FIELD_CLASS, SOFT_FOCUS_CLASS } from './fieldClass'
import SearchInput from './SearchInput'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: { content: [], last: true } })), post: vi.fn() } }))

// 회색 면 칸은 테두리가 없어 초점 고리가 유일한 초점 표시. 흐린 고리로 되돌아가지 않도록 확인
const INK_RING = 'ring-mb-text'

describe('테두리 있는 입력칸의 초점 표시', () => {
    it('떨어진 바깥 테두리 없이 1px 테두리와 안쪽 1px 고리로 붙은 2px 진한 선', () => {
        const classes = FIELD_CLASS.split(' ')

        expect(classes).toEqual(expect.arrayContaining(['border', 'ring-1', 'ring-inset', 'ring-transparent']))
        expect(classes).toEqual(expect.arrayContaining(['focus:outline-none', 'focus:border-mb-text', `focus:${INK_RING}`]))
    })

    it('오류면 초점이 있어도 테두리와 고리 모두 빨강', () => {
        expect(FIELD_CLASS.split(' ')).toEqual(expect.arrayContaining([
            'aria-[invalid=true]:border-mb-danger',
            'aria-[invalid=true]:focus:border-mb-danger',
            'aria-[invalid=true]:focus:ring-mb-danger',
        ]))
    })
})

describe('회색 면 입력칸의 초점 고리', () => {
    it('검색칸도 작성 화면 입력칸과 같은 고리', () => {
        render(<SearchInput label="곡 검색" />)

        expect(screen.getByRole('searchbox', { name: '곡 검색' })).toHaveClass(...SOFT_FOCUS_CLASS.split(' '))
        expect(SOFT_FIELD_CLASS).toContain(SOFT_FOCUS_CLASS)
    })

    it('초점은 진한 2px 고리, 오류는 초점이 있어도 빨간 고리', () => {
        const classes = SOFT_FIELD_CLASS.split(' ')

        expect(classes).toEqual(expect.arrayContaining(['ring-2', 'ring-transparent', `focus:${INK_RING}`]))
        expect(classes).toEqual(expect.arrayContaining(['aria-[invalid=true]:ring-mb-danger', 'aria-[invalid=true]:focus:ring-2']))
    })

    it('겉 칸이 고리를 맡는 사용자 이름 칸도 같고, 오류면 진한 고리 대신 빨간 고리', () => {
        const field = (error) => <UsernameField id="name" value="" onChange={() => {}} availability={{ status: 'idle' }} error={error} />
        const { rerender } = render(field(''))
        const box = screen.getByRole('textbox').parentElement
        expect(box.className).toContain(INK_RING)
        expect(box).not.toHaveClass('ring-mb-danger')

        rerender(field('이름을 입력해 주세요.'))
        expect(box).toHaveClass('ring-mb-danger')
        expect(box.className).not.toContain(INK_RING)
    })

    it('댓글 입력 상자는 안쪽 입력칸에 초점이 있을 때만 상자에 고리', () => {
        renderWithProviders(<CommentSection baseUrl="/api/board/1" reportType="POST_COMMENT" count={0} />, { user: { id: 1, username: 'me' } })

        expect(screen.getByRole('textbox').closest('.mb-tile')).toHaveClass(`has-[:is(input,textarea):focus]:${INK_RING}`)
    })
})
