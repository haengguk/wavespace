import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { WITHDRAWN_NAME } from '../../utils/userName'
import UserLink from './UserLink'

const boxOf = (props) => {
    const { unmount } = renderWithProviders(<UserLink className="shrink-0" {...props}><i data-testid="child" /></UserLink>)
    const { tagName, classList } = screen.getByTestId('child').parentElement
    const box = { tagName, flex: classList.contains('flex') }
    unmount()
    return box
}

describe('UserLink', () => {
    it('아바타 링크는 글자 줄 높이가 붙지 않는 상자라 이름과 가운데가 맞고, 이름 링크는 글자 흐름 그대로', () => {
        expect(boxOf({ decorative: true, userId: 7, username: '뮤직러버' })).toEqual({ tagName: 'A', flex: true })
        expect(boxOf({ decorative: true, userId: 7, username: WITHDRAWN_NAME })).toEqual({ tagName: 'SPAN', flex: true })
        expect(boxOf({ userId: 7, username: '뮤직러버' })).toEqual({ tagName: 'A', flex: false })
    })
})
