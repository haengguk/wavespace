import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setReducedMotion } from '../../test/browserMocks'
import { todayIso } from '../../utils/listenDate'
import ReviewDialog from './ReviewDialog'

describe('ReviewDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
    })

    it('평점 없이는 제출하지 않고 이유를 알림', async () => {
        const onSubmit = vi.fn()
        render(<ReviewDialog title="리뷰 쓰기" onSubmit={onSubmit} onClose={() => {}} />)
        const user = userEvent.setup()

        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '좋았습니다')
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(screen.getByRole('alert')).toHaveTextContent('평점을 선택해 주세요.')
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('본문을 비워도 평점만으로 제출 가능', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<ReviewDialog title="리뷰 쓰기" onSubmit={onSubmit} onClose={() => {}} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('radio', { name: '4점' }))
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(onSubmit).toHaveBeenCalledWith(4, '', null, '')
    })

    it('기존 평점으로 열면 첫 별이 아니라 선택된 별에 초점을 둠', () => {
        render(<ReviewDialog title="리뷰 수정" initialRating={4.5} onSubmit={vi.fn()} onClose={() => {}} />)

        const selected = screen.getByRole('radio', { name: '4.5점' })
        expect(selected).toBeChecked()
        expect(selected).toHaveFocus()
    })

    it('바뀐 내용이 없으면 취소로 확인 없이 바로 닫힘', async () => {
        const onClose = vi.fn()
        render(<ReviewDialog title="리뷰 수정" initialRating={4} initialComment="좋았어요" onSubmit={vi.fn()} onClose={onClose} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '취소' }))

        expect(onClose).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('heading', { name: '작성 중인 내용을 버리시겠습니까?' })).toBeNull()
    })

    it('바뀐 내용이 있으면 닫기 전 확인하고, 계속 쓰면 입력을 지키고 버리면 닫힘', async () => {
        const onClose = vi.fn()
        render(<ReviewDialog title="리뷰 쓰기" onSubmit={vi.fn()} onClose={onClose} />)
        const user = userEvent.setup()

        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '쓰던 글')
        await user.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('heading', { name: '작성 중인 내용을 버리시겠습니까?' })).toBeInTheDocument()

        // 확인 창이 닫혀도 그 close 이벤트가 리뷰 창의 onClose로 번지지 않아야 함
        await user.click(screen.getByRole('button', { name: '계속 쓰기' }))
        expect(onClose).not.toHaveBeenCalled()
        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveValue('쓰던 글')

        await user.click(screen.getByRole('button', { name: '취소' }))
        await user.click(screen.getByRole('button', { name: '버리고 닫기' }))
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('들은 날 선택지가 없는 대상(아티스트·수정)에는 들은 날 영역이 없음', () => {
        render(<ReviewDialog title="아티스트 리뷰" onSubmit={vi.fn()} onClose={() => {}} />)

        expect(screen.queryByRole('checkbox', { name: '들은 날 기록' })).not.toBeInTheDocument()
        expect(screen.queryByLabelText('들은 날')).not.toBeInTheDocument()
    })

    it('평점·제목·본문과 들은 날을 정해진 모양으로 넘김', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(
            <ReviewDialog
                title="리뷰 쓰기"
                listenOption={{ defaultRelisten: false }}
                onSubmit={onSubmit}
                onClose={() => {}}
            />,
        )
        const user = userEvent.setup()

        expect(screen.getByRole('checkbox', { name: '들은 날 기록' })).toBeChecked()
        await user.click(screen.getByRole('radio', { name: '4.5점' }))
        await user.type(screen.getByLabelText(/제목/), '  한 줄 요약 ')
        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '  다시 들어도 좋은 앨범  ')
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(onSubmit).toHaveBeenCalledWith(4.5, '다시 들어도 좋은 앨범', { listenedOn: todayIso(), relisten: false }, '한 줄 요약')
    })

    it('들은 날 기록을 끄면 들은 날 없이 넘김', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<ReviewDialog title="리뷰 쓰기" listenOption={{}} onSubmit={onSubmit} onClose={() => {}} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('checkbox', { name: '들은 날 기록' }))
        await user.click(screen.getByRole('radio', { name: '3점' }))
        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '무난')
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(onSubmit).toHaveBeenCalledWith(3, '무난', null, '')
    })
})
