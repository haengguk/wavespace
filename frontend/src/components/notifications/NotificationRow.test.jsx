import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import NotificationRow from './NotificationRow'

const ITEM = {
    id: 1,
    type: 'POST_COMMENT',
    createdAt: '2026-12-22T10:00:00',
    read: true,
    actor: { id: 2, username: 'wavespace', avatarPath: null, operator: true },
    target: { id: 3, title: '첫 글' },
    comment: { id: 4, preview: '확인했습니다' },
}

const renderRow = (item) => render(
    <MemoryRouter><ul><NotificationRow item={item} now={Date.parse('2026-12-22T11:00:00')} /></ul></MemoryRouter>,
)

describe('NotificationRow', () => {
    it('운영자가 남긴 알림은 이름 뒤에 운영자 표시와 로고', () => {
        const { container } = renderRow(ITEM)

        expect(screen.getByRole('link')).toHaveTextContent('wavespace 운영자 님이 ‘첫 글’에 댓글을 남겼습니다')
        expect(container.querySelector('[data-operator-logo]')).not.toBeNull()
    })

    it('회원이 남긴 알림에는 표시가 없고 문장도 그대로', () => {
        const { container } = renderRow({ ...ITEM, actor: { id: 5, username: '파도', avatarPath: null } })

        expect(screen.getByRole('link')).toHaveTextContent('파도님이 ‘첫 글’에 댓글을 남겼습니다')
        expect(container.querySelector('[data-operator-logo]')).toBeNull()
    })
})
