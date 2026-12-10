import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RatingPanel from './RatingPanel'

const SUMMARY = { reviewCount: 3, averageRating: 4.2 }

function Harness() {
    const [myRating, setMyRating] = useState(4)
    return (
        <RatingPanel
            summary={SUMMARY}
            myRating={myRating}
            writeLabel={myRating ? '내 평가 수정' : '평가하기'}
            onWrite={() => {}}
            onDelete={async () => setMyRating(null)}
        />
    )
}

describe('RatingPanel', () => {
    it('삭제 확인은 질문을 단추 묶음 이름으로 읽히게 하고, 취소하면 삭제 단추로 초점을 돌려줌', async () => {
        render(<Harness />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '삭제' }))
        const group = screen.getByRole('group', { name: '내 리뷰를 삭제하시겠습니까?' })
        expect(within(group).getByRole('button', { name: '취소' })).toHaveFocus()

        await user.click(within(group).getByRole('button', { name: '취소' }))
        expect(screen.queryByRole('group')).toBeNull()
        expect(screen.getByRole('button', { name: '삭제' })).toHaveFocus()
    })

    it('지운 뒤 삭제 단추가 사라지면 초점은 평가 단추로', async () => {
        render(<Harness />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '삭제' }))
        await user.click(within(screen.getByRole('group')).getByRole('button', { name: '삭제' }))

        expect(screen.queryByRole('button', { name: '삭제' })).toBeNull()
        expect(screen.getByRole('button', { name: '평가하기' })).toHaveFocus()
    })

    it('평가 전 내 평점 빈 별은 헤어라인 면 + 3:1 외곽선, 평가하면 채운 별', () => {
        const props = { summary: SUMMARY, writeLabel: '평가하기', onWrite: () => {} }
        const { rerender } = render(<RatingPanel {...props} myRating={null} />)
        const layers = () => screen.getByText('내 평점').parentElement.querySelectorAll('svg')

        const [emptyLayer, fillLayer] = layers()
        expect(emptyLayer).toHaveClass('fill-mb-border', 'text-mb-input-border')
        expect(emptyLayer).not.toHaveClass('text-mb-border')
        expect(fillLayer.style.clipPath).toBe('inset(0 100% 0 0)')

        rerender(<RatingPanel {...props} myRating={4} />)
        expect(layers()[1].style.clipPath).toBe('inset(0 0% 0 0)')
    })

    it('저장 중 알림 영역은 처음부터 붙어 있고 글자만 바뀜', () => {
        const props = { summary: SUMMARY, myRating: 3, writeLabel: '내 평가 수정', onWrite: () => {}, onQuickRate: vi.fn() }
        const { rerender } = render(<RatingPanel {...props} />)

        const status = screen.getByRole('status')
        expect(status).toHaveTextContent('')

        rerender(<RatingPanel {...props} ratingBusy />)
        expect(screen.getByRole('status')).toBe(status)
        expect(status).toHaveTextContent('저장 중')
    })
})
