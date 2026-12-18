import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setReducedMotion } from '../../test/browserMocks'
import { coverTone, FALLBACK_DARK } from '../../utils/coverTone'
import { todayIso } from '../../utils/listenDate'
import ReviewDialog from './ReviewDialog'

const TARGET = { title: '곡 이름', sub: '가수' }
const Dialog = (props) => <ReviewDialog title="리뷰 쓰기" target={TARGET} onSubmit={vi.fn()} onClose={() => {}} {...props} />

// 색을 미리 저장해 둔 커버 주소. jsdom은 그림을 읽지 못함
const coverWithTone = (name, tone) => {
    sessionStorage.setItem(`mb-cover-tone:2:https://is1-ssl.mzstatic.com/${name}/64x64bb.jpg`, JSON.stringify(tone))
    return `https://is1-ssl.mzstatic.com/${name}/300x300bb.jpg`
}

// 달력을 열어 그 아래 단추를 찾음. jsdom은 popover를 열 수 없어 열림 이벤트만 보내므로 숨은 요소까지 조회
const clearListenButton = async () => {
    await act(async () => {
        document.querySelector('.mb-date-popover').dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open' }))
    })
    return screen.findByRole('button', { name: '들은 날 기록 안 함', hidden: true })
}

describe('ReviewDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        // jsdom에 없는 popover API
        HTMLElement.prototype.hidePopover = vi.fn()
    })

    it('평점 없이는 제출하지 않고 이유를 알림', async () => {
        const onSubmit = vi.fn()
        render(<Dialog onSubmit={onSubmit} />)
        const user = userEvent.setup()

        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '좋았습니다')
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(screen.getByRole('alert')).toHaveTextContent('별점을 선택해 주세요.')
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('평점 없이 제출하면 오류를 별 바로 아래에 두고 첫 별로 초점을 옮김', async () => {
        render(<Dialog />)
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

    it('본문 안내 문구는 평가 대상 종류에 맞추고, 보이는 라벨이 없으므로 선택 입력임을 함께 알림', () => {
        render(<Dialog title="평가 수정" kind="ALBUM" />)

        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 앨범에 대한 생각을 남겨 주세요. (선택)')
    })

    it('제목은 40자까지 받고, 10자 이하로 남았을 때만 남은 글자 수를 알림', async () => {
        render(<Dialog initialHeadline={'가'.repeat(29)} />)
        const user = userEvent.setup()
        const field = screen.getByRole('textbox', { name: '제목 또는 한 줄 평 (선택)' })
        expect(field).toHaveAttribute('placeholder', '제목 또는 한 줄 평 (선택)')
        expect(field).not.toHaveAccessibleDescription()

        await user.type(field, '나')
        expect(field).toHaveAccessibleDescription('10자 남음')

        await user.type(field, '다'.repeat(20))
        expect(field.value).toHaveLength(40)
        expect(field).toHaveAccessibleDescription('0자 남음')
    })

    it('본문을 비워도 평점만으로 제출 가능', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<Dialog onSubmit={onSubmit} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('radio', { name: '4점' }))
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(onSubmit).toHaveBeenCalledWith(4, '', null, '')
    })

    it('새 리뷰를 열면 머리의 닫기 단추가 아니라 첫 별에 초점을 둠', () => {
        render(<Dialog />)

        expect(screen.getByRole('radio', { name: '0.5점' })).toHaveFocus()
        expect(screen.getByRole('button', { name: '닫기' })).toHaveClass('rounded-full')
    })

    it('기존 평점으로 열면 첫 별이 아니라 선택된 별에 초점을 둠', () => {
        render(<Dialog title="리뷰 수정" initialRating={4.5} />)

        const selected = screen.getByRole('radio', { name: '4.5점' })
        expect(selected).toBeChecked()
        expect(selected).toHaveFocus()
    })

    it('바뀐 내용이 없으면 확인 없이 바로 닫힘', async () => {
        const onClose = vi.fn()
        render(<Dialog title="리뷰 수정" initialRating={4} initialComment="좋았어요" onClose={onClose} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '닫기' }))

        expect(onClose).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('heading', { name: '작성 중인 내용을 버리시겠습니까?' })).toBeNull()
    })

    it('바뀐 내용이 있으면 닫기 전 확인하고, 계속 쓰면 입력을 지키고 버리면 닫힘', async () => {
        const onClose = vi.fn()
        render(<Dialog onClose={onClose} />)
        const user = userEvent.setup()

        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '쓰던 글')
        await user.click(screen.getByRole('button', { name: '닫기' }))
        expect(screen.getByRole('heading', { name: '작성 중인 내용을 버리시겠습니까?' })).toBeInTheDocument()

        // 확인 창이 닫혀도 그 close 이벤트가 리뷰 창의 onClose로 번지지 않아야 함
        await user.click(screen.getByRole('button', { name: '계속 쓰기' }))
        expect(onClose).not.toHaveBeenCalled()
        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveValue('쓰던 글')

        await user.click(screen.getByRole('button', { name: '닫기' }))
        await user.click(screen.getByRole('button', { name: '버리고 닫기' }))
        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('들은 날 선택지가 없는 대상(아티스트·수정)에는 들은 날 영역이 없음', () => {
        render(<Dialog />)

        expect(screen.queryByRole('button', { name: /들은 날|다시 들음/ })).not.toBeInTheDocument()
    })

    it('평점·제목·본문과 들은 날을 정해진 모양으로 넘김', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<Dialog listenOption={{ defaultRelisten: false }} onSubmit={onSubmit} />)
        const user = userEvent.setup()

        // 보이는 글이 단추 이름에 그대로 들어 있어야 음성 명령으로도 누를 수 있음
        expect(screen.getByRole('button', { name: '들은 날, 오늘 들음' })).toHaveTextContent('오늘 들음')
        await user.click(screen.getByRole('radio', { name: '4.5점' }))
        await user.type(screen.getByLabelText(/제목/), '  한 줄 요약 ')
        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '  다시 들어도 좋은 앨범  ')
        await user.click(screen.getByRole('button', { name: '등록' }))

        expect(onSubmit).toHaveBeenCalledWith(4.5, '다시 들어도 좋은 앨범', { listenedOn: todayIso(), relisten: false }, '한 줄 요약')
    })

    it('다시 들음은 눌림 상태로 켜고 끔', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<Dialog initialRating={4} listenOption={{ defaultRelisten: false }} onSubmit={onSubmit} />)
        const user = userEvent.setup()

        const relisten = screen.getByRole('button', { name: '다시 들음' })
        expect(relisten).toHaveAttribute('aria-pressed', 'false')
        await user.click(relisten)
        expect(relisten).toHaveAttribute('aria-pressed', 'true')

        await user.click(screen.getByRole('button', { name: '등록' }))
        expect(onSubmit).toHaveBeenCalledWith(4, '', { listenedOn: todayIso(), relisten: true }, '')
    })

    it('아티스트 사진은 넓은 배치와 좁은 배치 모두 원', () => {
        const { container } = render(<Dialog target={{ shape: 'round', title: 'Radiohead', sub: '아티스트' }} />)

        const photos = [...container.querySelectorAll('[data-initial]')].map((node) => node.parentElement)
        expect(photos).toHaveLength(2)
        for (const photo of photos) {
            expect(photo).toHaveClass('rounded-full')
            expect([...photo.classList].filter((name) => name.startsWith('rounded'))).toEqual(['rounded-full'])
        }
    })

    it('들은 날 기록을 끄면 들은 날 없이 넘기고, 초점은 다시 켜는 단추로 옮김', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<Dialog listenOption={{}} onSubmit={onSubmit} />)
        const user = userEvent.setup()

        await user.click(await clearListenButton())

        expect(screen.getByRole('button', { name: '들은 날 추가' })).toHaveFocus()
        expect(screen.queryByRole('button', { name: '다시 들음' })).toBeNull()

        await user.click(screen.getByRole('radio', { name: '3점' }))
        await user.type(screen.getByLabelText(/리뷰 \(선택\)/), '무난')
        await user.click(screen.getByRole('button', { name: '등록' }))
        expect(onSubmit).toHaveBeenCalledWith(3, '무난', null, '')
    })

    it('들은 날을 다시 켜면 날짜 단추로 초점을 옮기고 고른 값을 그대로 씀', async () => {
        const onSubmit = vi.fn().mockResolvedValue('')
        render(<Dialog initialRating={4} listenOption={{ defaultRelisten: true }} onSubmit={onSubmit} />)
        const user = userEvent.setup()

        await user.click(await clearListenButton())
        await user.click(screen.getByRole('button', { name: '들은 날 추가' }))
        expect(screen.getByRole('button', { name: '들은 날, 오늘 들음' })).toHaveFocus()

        await user.click(screen.getByRole('button', { name: '등록' }))
        expect(onSubmit).toHaveBeenCalledWith(4, '', { listenedOn: todayIso(), relisten: true }, '')
    })

    it('별을 올리면 점수도 같은 값으로 미리 보이고, 그동안 오류는 눈에만 감춤', async () => {
        render(<Dialog />)
        const user = userEvent.setup()
        expect(screen.getByText('별을 눌러 평가하세요')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: '등록' }))
        const alert = screen.getByRole('alert')
        expect(screen.queryByText('별을 눌러 평가하세요')).toBeNull()
        expect(alert).not.toHaveClass('sr-only')

        fireEvent.pointerEnter(screen.getByRole('radio', { name: '4.5점' }).closest('label'), { pointerType: 'mouse' })
        expect(screen.getByRole('radiogroup', { name: '별점' }).nextElementSibling).toHaveTextContent('4.5 / 5')
        expect(screen.getByRole('radiogroup', { name: '별점' }).nextElementSibling.querySelector('.lucide-star')).not.toBeNull()
        expect(screen.getByRole('alert')).toBe(alert)
        expect(alert).toHaveClass('sr-only')
    })

    it('본문을 눌러 쓰는 동안에는 초점 테두리를 감추고, 키보드로 옮기면 다시 그림', async () => {
        render(<Dialog />)
        const user = userEvent.setup()
        const dialog = screen.getByRole('dialog')

        await user.click(screen.getByLabelText(/리뷰 \(선택\)/))
        await user.keyboard('쓰는 중')
        expect(dialog).toHaveAttribute('data-pointer-focus')

        await user.tab({ shift: true })
        expect(screen.getByLabelText(/제목/)).toHaveFocus()
        expect(dialog).not.toHaveAttribute('data-pointer-focus')
    })

    it('저장 실패는 제출 단추와 같은 아래 줄에 알리고 입력을 지킴', async () => {
        const onSubmit = vi.fn().mockResolvedValue('평가를 등록하지 못했습니다.')
        render(<Dialog initialRating={4} initialComment="쓰던 글" onSubmit={onSubmit} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: '등록' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('평가를 등록하지 못했습니다.')
        expect(alert.parentElement).toContainElement(await screen.findByRole('button', { name: '등록' }))
        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveValue('쓰던 글')
    })

    describe('커버 색 면', () => {
        const panel = (container) => container.querySelector('[data-tone]')

        it('별과 초점선은 색 면의 글자색을 따름', () => {
            const cover = coverWithTone('blue', coverTone([60, 130, 220]))
            const { container } = render(<Dialog target={{ ...TARGET, cover }} />)

            const { style } = panel(container)
            for (const name of ['--mb-star', '--mb-star-edge', '--mb-accent']) {
                expect(style.getPropertyValue(name)).toBe(style.getPropertyValue('--mb-on-cover'))
            }
        })

        it('어두운 커버 색은 온보딩처럼 밝기를 올리되, 검은 커버에는 없던 색조를 만들지 않음', () => {
            const maroon = coverTone([80, 10, 20])
            const dark = render(<Dialog target={{ ...TARGET, cover: coverWithTone('maroon', maroon) }} />)
            expect(panel(dark.container).style.getPropertyValue('--mb-cover')).not.toBe(maroon.cover)
            dark.unmount()

            const black = render(<Dialog target={{ ...TARGET, cover: coverWithTone('black', FALLBACK_DARK) }} />)
            expect(panel(black.container).style.getPropertyValue('--mb-cover')).toBe('#18181b')
        })

        it('그림이 없거나 색을 읽을 수 없으면 연회색', () => {
            const { container } = render(<Dialog target={{ shape: 'round', title: 'Radiohead', photo: { fileName: 'Radiohead.jpg' } }} />)
            expect(panel(container).style.getPropertyValue('--mb-cover')).toBe('#f3f4f6')
        })
    })
})
