import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import SegmentBar from './SegmentBar'
import { categoryTone } from './vizColors'

const methods = [
    { key: 'PASSWORD', label: '이메일', value: 5, tone: categoryTone(0) },
    { key: 'GOOGLE', label: '구글', value: 9, tone: categoryTone(1) },
    { key: 'NAVER', label: '네이버', value: 0, tone: categoryTone(2) },
    { key: 'KAKAO', label: '카카오', value: 4, tone: categoryTone(3) },
]

describe('SegmentBar', () => {
    it('이름에 조각마다 값과 비율, 0인 조각은 그리지 않고 표에만 남김', () => {
        render(<SegmentBar title="가입 경로" parts={methods} noun="명" />)

        expect(screen.getByRole('img', { name: '가입 경로: 이메일 5명 28%, 구글 9명 50%, 카카오 4명 22%' })).toBeInTheDocument()
        const table = screen.getByRole('table', { name: '가입 경로 구성' })
        expect(within(table).getByRole('rowheader', { name: '네이버' })).toBeInTheDocument()
        expect(within(table).getAllByRole('row')).toHaveLength(5)
    })

    it('합계가 10 미만이면 비율 대신 n/N', () => {
        render(<SegmentBar title="평가 대상" parts={[
            { key: 'SONG', label: '곡', value: 3 },
            { key: 'ALBUM', label: '앨범', value: 1 },
        ]} noun="개" />)

        expect(screen.getByRole('img', { name: '평가 대상: 곡 3개 3/4, 앨범 1개 1/4' })).toBeInTheDocument()
    })

    it('초점이 들어오면 마지막 조각부터 말풍선, 화살표로 옮기고 Esc로 닫음', async () => {
        const user = userEvent.setup()
        render(<SegmentBar title="가입 경로" parts={methods} noun="명" />)

        await user.tab()
        expect(screen.getByText('카카오 · 4명 · 22%')).toBeInTheDocument()

        await user.keyboard('{ArrowLeft}')
        expect(screen.getByText('구글 · 9명 · 50%')).toBeInTheDocument()

        await user.keyboard('{Home}')
        expect(screen.getByText('이메일 · 5명 · 28%')).toBeInTheDocument()

        await user.keyboard('{Escape}')
        expect(screen.queryByText(/이메일 · 5명/)).not.toBeInTheDocument()
    })

    it('얇은 막대는 범례에 이름과 값, 두꺼운 막대는 조각 안에 비율이 있어 이름만', () => {
        const { container, rerender } = render(<SegmentBar title="가입 경로" parts={methods} noun="명" />)
        expect(within(container.querySelector('ul')).getByText('9명')).toBeInTheDocument()

        rerender(<SegmentBar title="가입 경로" parts={methods} noun="명" size="tall" />)
        const legend = container.querySelector('ul')
        expect(within(legend).getByText('구글')).toBeInTheDocument()
        expect(within(legend).queryByText('9명')).not.toBeInTheDocument()
        expect(within(screen.getByRole('img')).getByText('50%')).toBeInTheDocument()
    })

    it('합계가 0이면 막대 대신 빈 문구', () => {
        render(<SegmentBar title="가입 경로" parts={methods.map((part) => ({ ...part, value: 0 }))} emptyText="회원이 없습니다" />)

        expect(screen.getByText('회원이 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('img')).not.toBeInTheDocument()
    })
})
