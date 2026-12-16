import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SegmentedControl from './SegmentedControl'
import Tabs from './Tabs'
import { tabPanelProps } from './tabIds'

const ITEMS = [
    { key: 'hot', label: '화제순' },
    { key: 'latest', label: '최신순' },
    { key: 'rating', label: '평점순' },
]

function Segmented(props) {
    const [value, setValue] = useState('hot')
    return <SegmentedControl label="정렬" items={ITEMS} value={value} onChange={setValue} {...props} />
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

    it('눌러서 고르면 초점 테두리를 감추고, 다른 키를 쳐도 그대로이며, 방향키로 옮기면 다시 그림', async () => {
        render(<Segmented />)
        const user = userEvent.setup()
        const group = screen.getByRole('radiogroup')

        await user.click(screen.getByRole('radio', { name: '최신순' }))
        expect(group).toHaveAttribute('data-pointer-focus')
        await user.keyboard('{Shift}')
        expect(group).toHaveAttribute('data-pointer-focus')

        await user.keyboard('{ArrowRight}')
        expect(group).not.toHaveAttribute('data-pointer-focus')
    })

    it('기본은 흰 면에 옅은 그림자, ink는 선택 칩처럼 강조 면에 강조 글자이고 그림자 없음', async () => {
        const { container, rerender } = render(<Segmented />)
        const indicator = () => container.querySelector('.mb-seg-indicator')
        const user = userEvent.setup()

        expect(indicator()).toHaveClass('bg-mb-surface')
        expect(indicator().className).toContain('shadow-')
        expect(screen.getByRole('radio', { name: '화제순' })).toHaveClass('text-mb-text')

        rerender(<Segmented variant="ink" />)
        expect(indicator()).toHaveClass('bg-mb-accent')
        expect(indicator()).not.toHaveClass('bg-mb-surface')
        expect(indicator().className).not.toContain('shadow-')

        await user.click(screen.getByRole('radio', { name: '최신순' }))
        expect(screen.getByRole('radio', { name: '최신순' })).toHaveClass('text-mb-accent-ink', 'focus-visible:outline-mb-accent-ink')
        expect(screen.getByRole('radio', { name: '화제순' })).toHaveClass('text-mb-text-2')
        expect(screen.getByRole('radio', { name: '화제순' })).not.toHaveClass('text-mb-accent-ink')
    })
})

function FillTabs({ fill }) {
    const [value, setValue] = useState('all')
    const items = [
        { key: 'all', label: '전체' },
        { key: 'music', label: '음악' },
        { key: 'people', label: '회원 10+' },
        { key: 'lists', label: '리스트 10+' },
    ]
    return <Tabs label="검색 범위" items={items} value={value} onChange={setValue} fill={fill} />
}

const setGeometry = (element, props) => {
    Object.entries(props).forEach(([key, value]) => {
        Object.defineProperty(element, key, { configurable: true, writable: true, value })
    })
}

describe('Tabs', () => {
    it.each([true, 'mobile'])('fill(%s) 탭은 글자 폭 아래로 줄지 않고, 넘치면 잘라내지 않고 고른 탭까지 가로로 넘김', async (fill) => {
        render(<FillTabs fill={fill} />)
        const user = userEvent.setup()

        const list = screen.getByRole('tablist', { name: '검색 범위' })
        expect(list).toHaveClass('overflow-x-auto')
        expect(list.className).not.toMatch(/overflow-hidden/)
        const tabs = screen.getAllByRole('tab')
        tabs.forEach((tab) => {
            expect(tab).toHaveClass('min-w-fit', 'flex-1')
            expect(tab).not.toHaveClass('min-w-0')
        })

        // 200% 확대한 360px 화면처럼 180px 줄에 탭 넷(60px씩)이 들어가지 않는 상황
        setGeometry(list, { clientWidth: 180, scrollWidth: 240, scrollLeft: 0 })
        tabs.forEach((tab, index) => setGeometry(tab, { offsetLeft: index * 60, offsetWidth: 60 }))
        await user.click(tabs[3])
        expect(tabs[3]).toHaveAttribute('aria-selected', 'true')
        expect(list.scrollLeft).toBe(60)
    })

    describe('오른쪽 흐림', () => {
        let resize
        // 탭 넷이 같은 폭으로 놓인 줄. scrollWidth는 밑줄 표시자가 줄 밖으로 나간 만큼 커질 수 있음
        const layout = ({ clientWidth, tabWidth, scrollWidth = Math.max(clientWidth, tabWidth * 4), scrollLeft = 0 }) => {
            setGeometry(screen.getByRole('tablist'), { clientWidth, scrollWidth, scrollLeft })
            screen.getAllByRole('tab').forEach((tab, index) => setGeometry(tab, { offsetLeft: index * tabWidth, offsetWidth: tabWidth }))
        }
        const faded = () => screen.getByRole('tablist').className.includes('mask-image')

        beforeEach(() => {
            const callbacks = new Set()
            resize = () => act(() => callbacks.forEach((callback) => callback()))
            vi.stubGlobal('ResizeObserver', class {
                constructor(callback) { this.callback = callback }
                observe() { callbacks.add(this.callback) }
                disconnect() { callbacks.delete(this.callback) }
            })
        })
        afterEach(() => vi.unstubAllGlobals())

        it('넘치는 줄은 끝까지 넘기기 전에만 흐림', () => {
            render(<FillTabs />)
            layout({ clientWidth: 180, tabWidth: 60 })
            resize()
            expect(faded()).toBe(true)

            layout({ clientWidth: 180, tabWidth: 60, scrollLeft: 60 })
            fireEvent.scroll(screen.getByRole('tablist'))
            expect(faded()).toBe(false)
        })

        it('줄 폭이 바뀌는 순간 옛 자리에 있는 밑줄이 줄 밖으로 나가도 흐림 없음', async () => {
            render(<FillTabs />)
            await userEvent.setup().click(screen.getAllByRole('tab')[3])

            // 뒤에서 연 탭은 폭 0으로 먼저 그려지고, 폭이 잡힐 때 밑줄은 아직 right: -134px
            layout({ clientWidth: 400, tabWidth: 100, scrollWidth: 534 })
            resize()
            expect(faded()).toBe(false)
        })

        it('밑줄 스프링이 줄 끝을 넘는 동안 다시 그려도 흐림 없음', () => {
            const { rerender } = render(<FillTabs />)
            layout({ clientWidth: 400, tabWidth: 100, scrollWidth: 410 })
            rerender(<FillTabs fill />)
            expect(faded()).toBe(false)
        })
    })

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
