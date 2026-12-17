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

        expect(screen.getByRole('alert')).toHaveTextContent('별점을 선택해 주세요.')
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('전체 화면 배치에서 평점 없이 제출하면 오류를 별 바로 아래에 두고 첫 별로 초점을 옮김', async () => {
        render(<ReviewDialog title="리뷰 쓰기" target={{ title: '곡 이름', sub: '가수' }} onSubmit={vi.fn()} onClose={() => {}} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '등록' }))

        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent('별점을 선택해 주세요.')
        expect(alert).toHaveAttribute('id', 'review-rating-error')
        // 별 묶음 바로 다음, 본문 칸보다 앞
        const stars = screen.getByRole('radiogroup', { name: '별점' })
        const comment = screen.getByLabelText(/리뷰 \(선택\)/)
        expect(stars.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(alert.compareDocumentPosition(comment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getByRole('radio', { name: '0.5점' })).toHaveFocus()
        // 별 묶음에 오류 상태와 설명 연결
        expect(stars).toHaveAttribute('aria-invalid', 'true')
        expect(stars).toHaveAccessibleDescription('별점을 선택해 주세요.')

        await user.click(screen.getByRole('radio', { name: '3점' }))
        expect(screen.queryByRole('alert')).toBeNull()
        expect(stars).not.toHaveAttribute('aria-invalid')
        expect(stars).not.toHaveAttribute('aria-describedby')
    })

    it('본문 안내 문구는 평가 대상 종류에 맞춤', () => {
        render(<ReviewDialog title="평가 수정" kind="ALBUM" onSubmit={vi.fn()} onClose={() => {}} />)

        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 앨범에 대한 생각을 남겨 주세요.')
    })

    it('본문을 비워도 평점만으로 제출 가능', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<ReviewDialog title="리뷰 쓰기" onSubmit={onSubmit} onClose={() => {}} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('radio', { name: '4점' }))
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(onSubmit).toHaveBeenCalledWith(4, '', null, '')
    })

    it('새 리뷰를 열면 머리의 닫기 단추가 아니라 첫 별에 초점을 둠', () => {
        render(<ReviewDialog title="리뷰 쓰기" target={{ title: '곡 이름', sub: '가수' }} onSubmit={vi.fn()} onClose={() => {}} />)

        expect(screen.getByRole('radio', { name: '0.5점' })).toHaveFocus()
        expect(screen.getByRole('button', { name: '닫기' })).toHaveClass('rounded-full')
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

    it('넓은 배치의 다시 들음 체크는 들은 기록 창과 같은 이름', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<ReviewDialog title="평가 남기기" target={{ title: '곡 이름', sub: '가수' }} initialRating={4} listenOption={{ defaultRelisten: false }} onSubmit={onSubmit} onClose={() => {}} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('checkbox', { name: '다시 들음' }))
        await user.click(screen.getByRole('button', { name: '등록' }))
        expect(onSubmit).toHaveBeenCalledWith(4, '', { listenedOn: todayIso(), relisten: true }, '')
    })

    it('아티스트 사진은 넓은 배치와 좁은 배치 모두 원', () => {
        const { container } = render(<ReviewDialog title="평가 남기기" target={{ shape: 'round', title: 'Radiohead', sub: '아티스트' }} onSubmit={vi.fn()} onClose={() => {}} />)

        const photos = [...container.querySelectorAll('[data-initial]')].map((node) => node.parentElement)
        expect(photos).toHaveLength(2)
        for (const photo of photos) {
            expect(photo).toHaveClass('rounded-full')
            expect([...photo.classList].filter((name) => name.startsWith('rounded'))).toEqual(['rounded-full'])
        }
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
