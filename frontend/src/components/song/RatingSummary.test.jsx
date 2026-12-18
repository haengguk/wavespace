import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BELOW_MD } from '../../hooks/useMediaQuery'
import { setMediaMatches } from '../../test/browserMocks'
import RatingSummary, { MyRating } from './RatingSummary'

const empty = { reviewCount: 0, averageRating: 0, distribution: [] }
const rated = { reviewCount: 3, averageRating: 4.5, distribution: [{ rating: 4.5, count: 2 }, { rating: 5, count: 1 }] }

describe('RatingSummary', () => {
    it('평가가 없으면 타일 하나에 안내·리뷰 쓰기 | 내 평점을 두고 빈 평균·빈 분포·평가 상태 줄은 없음', async () => {
        const onWrite = vi.fn()
        render(<RatingSummary summary={empty} myRating={0} onQuickRate={vi.fn()} onWrite={onWrite} writeLabel="리뷰 쓰기" />)

        expect(screen.getByText('아직 평가와 리뷰가 없습니다.')).toBeInTheDocument()
        expect(screen.queryByText('5점 만점')).toBeNull()
        expect(screen.queryByRole('list', { name: /별점 분포/ })).toBeNull()
        expect(screen.queryByText('아직 평가하지 않았습니다.')).toBeNull()
        expect(screen.getByRole('radiogroup', { name: '바로 별점 남기기' })).toBeInTheDocument()
        expect(screen.getByText('별을 누르거나 밀면 바로 저장됩니다.')).toBeInTheDocument()
        await userEvent.setup().click(screen.getByRole('button', { name: '리뷰 쓰기' }))
        expect(onWrite).toHaveBeenCalledTimes(1)
    })

    it('로그인 전에는 내 평점 안내가 로그인 후 평가', () => {
        render(<RatingSummary summary={empty} myRating={0} onQuickRate={vi.fn()} signedIn={false} />)

        expect(screen.getByText('로그인 후 바로 평가할 수 있습니다.')).toBeInTheDocument()
    })

    it('평가가 있으면 큰 평균과 분포, 내 평점 제목 줄 오른쪽에 삭제', () => {
        render(<RatingSummary summary={rated} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} />)

        expect(screen.getByText('4.5')).toBeInTheDocument()
        expect(screen.getByText('5점 만점')).toBeInTheDocument()
        const title = screen.getByRole('heading', { name: '내 별점' })
        expect(title.parentElement.parentElement).toContainElement(screen.getByRole('button', { name: '삭제' }))
        expect(screen.getByText('별을 누르거나 밀면 바로 저장됩니다.')).toBeInTheDocument()
    })

    it('삭제 확인은 별점만이면 내 평가, 글이 있으면 리뷰와 별점을 함께 지운다고 물음', async () => {
        const events = userEvent.setup()
        const { rerender } = render(<RatingSummary summary={rated} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} />)

        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(screen.getByRole('group', { name: '내 평가를 삭제하시겠습니까?' })).toBeInTheDocument()

        rerender(<RatingSummary summary={rated} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} withText />)
        expect(screen.getByRole('group', { name: '리뷰와 별점을 삭제하시겠습니까?' })).toBeInTheDocument()
    })
})

// 화면처럼 저장이 끝나면 값과 집계가 바뀌는 감싸개. finish(성공 여부)로 저장을 끝냄
function Quick({ initial = 0, api, ...props }) {
    const [rating, setRating] = useState(initial)
    const [busy, setBusy] = useState(false)
    const onQuickRate = async (next) => {
        api.calls.push(next)
        setBusy(true)
        const saved = await new Promise((resolve) => { api.finish = resolve })
        if (saved) setRating(next)
        setBusy(false)
        return saved
    }
    return <RatingSummary summary={rating ? rated : empty} myRating={rating} onQuickRate={onQuickRate} ratingBusy={busy} {...props} />
}

describe('MyRating 키보드', () => {
    it('미리보기 동안 고른 점수와 저장 전임을 알리고, 저장이 끝나 배치가 바뀌어도 초점 유지', async () => {
        const events = userEvent.setup()
        const api = { calls: [] }
        render(<Quick api={api} />)

        screen.getByRole('radio', { name: '0.5점' }).focus()
        await events.keyboard('{ArrowLeft}{ArrowLeft}')
        expect(screen.getByText('4.5점 · 저장 전')).toBeInTheDocument()
        expect(screen.getByRole('status')).toHaveTextContent('아직 저장하지 않았습니다. Enter로 저장하고 Esc로 취소합니다.')
        expect(api.calls).toEqual([])

        await events.keyboard('{Enter}')
        expect(api.calls).toEqual([4.5])
        expect(screen.getByRole('status')).toHaveTextContent('저장 중')
        expect(screen.getByRole('radio', { name: '4.5점' })).toHaveFocus()

        await act(async () => { api.finish(true) })
        expect(screen.getByText('5점 만점')).toBeInTheDocument()
        expect(screen.getByText('4.5점으로 평가했습니다.')).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: '4.5점' })).toHaveFocus()
    })

    it('저장에 실패하면 별과 초점이 저장된 점수로 돌아옴', async () => {
        const events = userEvent.setup()
        const api = { calls: [] }
        render(<Quick initial={3} api={api} />)

        screen.getByRole('radio', { name: '3점' }).focus()
        await events.keyboard('{ArrowRight}{Enter}')
        expect(screen.getByRole('radio', { name: '3.5점' })).toBeChecked()

        await act(async () => { api.finish(false) })
        expect(screen.getByRole('radio', { name: '3점' })).toBeChecked()
        expect(screen.getByRole('radio', { name: '3점' })).toHaveFocus()
    })

    it('별에서 삭제로 옮기며 저장이 시작돼도 삭제 단추의 초점 유지', async () => {
        const events = userEvent.setup()
        const api = { calls: [] }
        render(<Quick initial={3} api={api} onDelete={vi.fn()} />)

        screen.getByRole('radio', { name: '3점' }).focus()
        await events.keyboard('{ArrowRight}')
        await events.tab({ shift: true })

        expect(api.calls).toEqual([3.5])
        const remove = screen.getByRole('button', { name: '삭제' })
        expect(remove).toHaveFocus()
        expect(remove).toHaveAttribute('aria-disabled', 'true')
        await events.keyboard('{Enter}')
        expect(screen.queryByRole('group', { name: /삭제하시겠습니까/ })).toBeNull()
    })

    it('로그인 전에는 초점이 나가도 로그인으로 보내지 않고 Enter에서만 이어 감', async () => {
        const events = userEvent.setup()
        const onQuickRate = vi.fn(() => Promise.resolve(false))
        render(<MyRating myRating={0} onQuickRate={onQuickRate} signedIn={false} />)

        screen.getByRole('radio', { name: '0.5점' }).focus()
        await events.keyboard('{ArrowRight}{ArrowRight}')
        expect(screen.getByText('Enter를 누르면 로그인으로 이어집니다.')).toBeInTheDocument()
        await events.tab()
        expect(onQuickRate).not.toHaveBeenCalled()

        await events.tab({ shift: true })
        await events.keyboard('{ArrowRight}{Enter}')
        expect(onQuickRate).toHaveBeenCalledTimes(1)
    })
})

describe('RatingSummary 좁은 화면', () => {
    beforeEach(() => setMediaMatches(BELOW_MD, true))

    const myRatingGroup = () => screen.getByRole('radiogroup', { name: '바로 별점 남기기' })
    const tile = () => myRatingGroup().closest('.mb-tile')

    it('타일 하나에 평균·인원·낮은 분포·내 별점을 두고, 최근 평가자는 타일 바로 아래', () => {
        render(
            <RatingSummary summary={{ ...rated, reviewCount: 1288 }} myRating={0} onQuickRate={vi.fn()} onSelectRating={vi.fn()}>
                <p>최근 평가자</p>
            </RatingSummary>,
        )

        expect(tile()).toContainElement(screen.getByText('5점 만점에 4.5점'))
        expect(tile()).toContainElement(screen.getByText('평가 1,288명'))
        expect(tile()).toContainElement(screen.getByRole('list', { name: /별점 분포/ }))
        expect(tile().nextElementSibling).toHaveTextContent('최근 평가자')
        expect(screen.getByRole('list', { name: /별점 분포/ })).toHaveClass('h-12')
    })

    it('막대는 고르지 않고 분포 전체가 리뷰 화면을 여는 단추. 글 리뷰가 없으면 단추도 없음', async () => {
        const onOpenReviews = vi.fn()
        const onSelectRating = vi.fn()
        const { rerender } = render(<RatingSummary summary={rated} myRating={0} onQuickRate={vi.fn()} onSelectRating={onSelectRating} onOpenReviews={onOpenReviews} />)

        expect(screen.queryByRole('button', { name: '4.5점 2명' })).toBeNull()
        await userEvent.setup().click(screen.getByRole('button', { name: '별점별 리뷰 보기' }))
        // 돌아올 때 초점을 되돌리도록 단추 이름을 넘김
        expect(onOpenReviews).toHaveBeenCalledExactlyOnceWith('별점별 리뷰 보기')
        expect(onSelectRating).not.toHaveBeenCalled()

        rerender(<RatingSummary summary={rated} myRating={0} onQuickRate={vi.fn()} />)
        expect(screen.queryByRole('button', { name: '별점별 리뷰 보기' })).toBeNull()
    })

    it('첫 평가로 빈 타일에서 통합 타일로 바뀌어도 같은 별 입력과 초점 유지', async () => {
        const events = userEvent.setup()
        const api = { calls: [] }
        render(<Quick api={api} />)
        const group = myRatingGroup()

        await events.click(screen.getByRole('radio', { name: '4점' }))
        expect(screen.getByRole('status')).toHaveTextContent('저장 중')
        await act(async () => { api.finish(true) })

        expect(screen.getByText('평가 3명')).toBeInTheDocument()
        expect(myRatingGroup()).toBe(group)
        expect(screen.getByRole('radio', { name: '4점' })).toHaveFocus()
    })

    it('화면 폭이 바뀌어도 고르던 별점 유지', async () => {
        const events = userEvent.setup()
        render(<RatingSummary summary={rated} myRating={3} onQuickRate={vi.fn()} />)

        screen.getByRole('radio', { name: '3점' }).focus()
        await events.keyboard('{ArrowRight}')
        expect(screen.getByText('3.5점 · 저장 전')).toBeInTheDocument()

        act(() => setMediaMatches(BELOW_MD, false))
        expect(screen.getByText('5점 만점')).toBeInTheDocument()
        expect(screen.getByText('3.5점 · 저장 전')).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: '3.5점' })).toHaveFocus()
    })
})

describe('MyRating 좁은 배치', () => {
    it('compact는 제목 줄에 상태를 두고 안내는 낭독기에만, 키보드로 고르는 동안에는 보임', async () => {
        const events = userEvent.setup()
        const { rerender } = render(<MyRating density="compact" myRating={0} onQuickRate={vi.fn()} onDelete={vi.fn()} />)

        expect(screen.getByText('눌러서 평가')).toBeInTheDocument()
        expect(screen.queryByText('아직 평가하지 않았습니다.')).toBeNull()
        expect(screen.getByText('별을 누르거나 밀면 바로 저장됩니다.')).toHaveClass('sr-only')
        expect(screen.queryByRole('button', { name: '삭제' })).toBeNull()

        rerender(<MyRating density="compact" myRating={4.5} onQuickRate={vi.fn()} onDelete={vi.fn()} />)
        expect(screen.getByRole('heading', { name: '내 별점' }).parentElement).toHaveTextContent('내 별점4.5점')
        expect(screen.getByRole('button', { name: '삭제' })).toBeInTheDocument()

        screen.getByRole('radio', { name: '4.5점' }).focus()
        await events.keyboard('{ArrowRight}')
        expect(screen.getByText('5점 · 저장 전')).toBeInTheDocument()
        expect(screen.getByText('Enter로 저장하고 Esc로 취소합니다.')).not.toHaveClass('sr-only')
    })

    it('로그인 전이면 눌러서 평가 대신 로그인 후 평가, 내 평가를 확인하기 전에는 상태를 말하지 않음', () => {
        const { rerender } = render(<MyRating density="compact" myRating={0} onQuickRate={vi.fn()} signedIn={false} />)
        expect(screen.getByText('로그인 후 평가')).toBeInTheDocument()

        rerender(<MyRating key="locked" density="compact" myRating={0} onQuickRate={vi.fn()} locked />)
        expect(screen.queryByText(/평가$/)).toBeNull()
    })

    it.each(['default', 'compact'])('%s의 삭제 확인은 제목 줄 자리에 겹쳐 별과 안내를 밀지 않음', async (density) => {
        const events = userEvent.setup()
        render(<MyRating density={density} myRating={4} onQuickRate={vi.fn()} onDelete={vi.fn()} />)

        await events.click(screen.getByRole('button', { name: '삭제' }))

        const confirm = screen.getByRole('group', { name: '내 평가를 삭제하시겠습니까?' })
        expect(confirm).toHaveClass('absolute')
        expect(confirm.parentElement).toContainElement(screen.getByRole('heading', { name: '내 별점', hidden: true }))
        expect(confirm.parentElement).not.toContainElement(screen.getByRole('radiogroup', { name: '바로 별점 남기기' }))
        expect(screen.getByText('별을 누르거나 밀면 바로 저장됩니다.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()
    })

    it('inline은 제목과 별만 두고, 평가한 뒤에는 점수를 글자로 되풀이하지 않고 제목 밑에 삭제만 더함', async () => {
        const events = userEvent.setup()
        const { rerender } = render(<MyRating density="inline" myRating={0} onQuickRate={vi.fn()} onDelete={vi.fn()} />)
        const group = screen.getByRole('radiogroup', { name: '바로 별점 남기기' })
        // 반쪽 별의 눌림 폭 24px을 지키도록 별 칸은 줄이지 않음
        expect(group.firstElementChild).toHaveStyle({ width: '48px' })
        expect(screen.queryByRole('button', { name: '삭제' })).toBeNull()

        rerender(<MyRating density="inline" myRating={4.5} onQuickRate={vi.fn()} onDelete={vi.fn()} />)
        expect(screen.getByRole('radiogroup', { name: '바로 별점 남기기' })).toBe(group)
        expect(screen.getByRole('radio', { name: '4.5점' })).toBeChecked()
        expect(screen.queryByText(/^[\d.]+점$/)).toBeNull()
        expect(screen.getByRole('button', { name: '삭제' }).parentElement).toContainElement(screen.getByRole('heading', { name: '내 별점' }))

        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(screen.getByRole('group', { name: '내 평가를 삭제하시겠습니까?' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('button', { name: '삭제' })).toHaveFocus()
    })
})
