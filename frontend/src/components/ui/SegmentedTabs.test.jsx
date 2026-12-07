import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import SegmentedControl from './SegmentedControl'
import Tabs from './Tabs'
import { tabPanelProps } from './tabIds'

const ITEMS = [
    { key: 'hot', label: '화제순' },
    { key: 'latest', label: '최신순' },
    { key: 'rating', label: '평점순' },
]

function Segmented() {
    const [value, setValue] = useState('hot')
    return <SegmentedControl label="정렬" items={ITEMS} value={value} onChange={setValue} />
}

function TabbedPanel() {
    const [value, setValue] = useState('home')
    const items = [
        { key: 'home', label: '홈' },
        { key: 'reviews', label: '리뷰' },
        { key: 'lists', label: '리스트' },
    ]
    return (
        <>
            <Tabs label="앨범 탭" idBase="album" items={items} value={value} onChange={setValue} />
            <div {...tabPanelProps('album', value)}>{value} 내용</div>
        </>
    )
}

describe('SegmentedControl', () => {
    it('고른 칸만 aria-checked이고 탭 순서에 들어감', () => {
        render(<Segmented />)

        const hot = screen.getByRole('radio', { name: '화제순' })
        expect(hot).toHaveAttribute('aria-checked', 'true')
        expect(hot).toHaveAttribute('tabindex', '0')
        expect(screen.getByRole('radio', { name: '최신순' })).toHaveAttribute('tabindex', '-1')
    })

    it('방향키로 고르며 끝에서 처음으로 돌아가고 포커스도 따라감', async () => {
        render(<Segmented />)
        const user = userEvent.setup()

        screen.getByRole('radio', { name: '화제순' }).focus()
        await user.keyboard('{ArrowRight}')
        expect(screen.getByRole('radio', { name: '최신순' })).toHaveAttribute('aria-checked', 'true')
        expect(screen.getByRole('radio', { name: '최신순' })).toHaveFocus()

        await user.keyboard('{ArrowLeft}{ArrowLeft}')
        expect(screen.getByRole('radio', { name: '평점순' })).toHaveAttribute('aria-checked', 'true')
        expect(screen.getByRole('radio', { name: '평점순' })).toHaveFocus()
    })
})

describe('Tabs', () => {
    it('고른 탭과 패널이 id로 이어짐', () => {
        render(<TabbedPanel />)

        const tab = screen.getByRole('tab', { name: '홈' })
        expect(tab).toHaveAttribute('aria-selected', 'true')
        const panel = screen.getByRole('tabpanel')
        expect(panel).toHaveAttribute('aria-labelledby', tab.id)
        expect(tab).toHaveAttribute('aria-controls', panel.id)
    })

    it('방향키·Home·End로 탭을 옮기면 패널도 바뀜', async () => {
        render(<TabbedPanel />)
        const user = userEvent.setup()

        screen.getByRole('tab', { name: '홈' }).focus()
        await user.keyboard('{ArrowRight}')
        expect(screen.getByRole('tab', { name: '리뷰' })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tabpanel')).toHaveTextContent('reviews 내용')

        await user.keyboard('{End}')
        expect(screen.getByRole('tab', { name: '리스트' })).toHaveFocus()
        await user.keyboard('{Home}')
        expect(screen.getByRole('tab', { name: '홈' })).toHaveAttribute('aria-selected', 'true')
        await user.keyboard('{ArrowLeft}')
        expect(screen.getByRole('tab', { name: '리스트' })).toHaveAttribute('aria-selected', 'true')
    })
})
