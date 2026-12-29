import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { coverTone } from '../../utils/coverTone'
import { coverScopeStyle } from '../layout/coverHeadStore'
import LikeButton from './LikeButton'

const classesOf = (props) => {
    const { unmount } = renderWithProviders(<LikeButton label="좋아요" count={3} onClick={() => {}} {...props} />)
    const classes = [...screen.getByRole('button', { name: '좋아요 3' }).classList]
    unmount()
    return classes
}

describe('LikeButton', () => {
    it('누른 좋아요는 목록·상세·댓글 모두 빨강이고, 마우스를 올려도 검정으로 바뀌지 않음', () => {
        for (const props of [{ quiet: true }, {}, { quiet: true, small: true }]) {
            const liked = classesOf({ ...props, liked: true })
            expect(liked).toContain('text-mb-like')
            expect(liked.filter((name) => name.startsWith('hover:text-'))).toEqual([])
            expect(classesOf({ ...props, liked: false })).not.toContain('text-mb-like')
        }
    })

    it('커버 머리 위에서는 빨강 대신 머리 글자색', () => {
        const style = coverScopeStyle(coverTone([80, 10, 20]))
        expect(style['--mb-like']).toBe(style['--mb-on-cover'])
    })
})
