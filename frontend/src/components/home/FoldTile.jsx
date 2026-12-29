import { createContext, use, useId, useRef, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useListSnapshot } from '../../hooks/useListSnapshot'
import { coverAt } from '../../utils/coverUrl'
import { reviewSubject } from '../../utils/reviewSubject'
import { authorName } from '../../utils/userName'
import { Button, OperatorBadge, SubjectArt } from '../ui'

const COVERS = 3
const FoldContext = createContext(null)

// 펼친 목록 맨 아래. 남은 것이 있으면 더 보기, 그 옆에 접기
export function FoldTileFooter({ list, moreLabel }) {
    const fold = use(FoldContext)
    return (
        <div className="flex flex-wrap items-center justify-center gap-x-2 py-3">
            {list?.state === 'ready' && list.hasMore && (
                <Button variant="secondary" loading={list.loadingMore} onClick={list.loadMore}>{moreLabel}</Button>
            )}
            <Button variant="ghost" onClick={fold}>접기<ChevronUp className="h-4 w-4" aria-hidden="true" /></Button>
        </div>
    )
}

// 한 사람의 활동 여럿을 접어 둔 회색 타일. 글 리뷰 묶음과 별점 묶음이 같이 쓰고, 늘 그 사람의 리뷰 바로 아래에 놓임.
// 머리는 겹친 커버와 한 줄 문구('지인 님' + phrase + count)이고, 펼친 목록은 같은 타일 안에 이어짐.
// 좁으면 이름만 줄여 무엇이 몇 개인지는 항상 남김. 펼친 동안은 머리가 상단 막대 아래에 붙어 누구의 묶음인지와 접기가 계속 보임.
// stateKey는 뒤로 돌아왔을 때 펼침을 되살리는 열쇠, children은 처음 펼칠 때 그리는 목록(끝에 FoldTileFooter)
export default function FoldTile({ actor, reviews, phrase, count, stateKey, children }) {
    const { restored, save } = useListSnapshot(`${stateKey} open`)
    const [open, setOpen] = useState(Boolean(restored?.open))
    const [opened, setOpened] = useState(open)
    const panelId = useId()
    const tileRef = useRef(null)
    const headRef = useRef(null)
    const covers = reviews.slice(0, COVERS)

    const toggle = () => {
        // 긴 목록을 중간이나 맨 아래에서 접으면 보던 자리가 다른 글로 바뀌므로 묶음의 처음으로 옮긴 뒤 접음
        const tile = tileRef.current
        if (open && tile.getBoundingClientRect().top < parseFloat(getComputedStyle(tile).scrollMarginTop || '0')) {
            tile.scrollIntoView({ block: 'start' })
        }
        setOpened(true)
        setOpen(!open)
        save({ items: [], open: !open })
    }

    // 누른 단추가 접히며 사라지므로 초점은 머리로
    const foldFromBottom = () => {
        headRef.current.focus({ preventScroll: true })
        toggle()
    }

    return (
        <div ref={tileRef} className="mb-tile mb-5 scroll-mt-20 md:mb-6">
            <button
                ref={headRef}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={toggle}
                className={`group flex min-h-14 w-full items-center gap-2.5 rounded-[18px] bg-[var(--mb-fill)] px-3.5 text-left transition-colors hover:bg-mb-surface-2 md:min-h-16 md:gap-3.5 md:px-5 ${open ? 'sticky top-16 z-20 [@media(max-height:500px)]:static' : ''}`}
            >
                <span aria-hidden="true" className="flex shrink-0 [--fan-gap:var(--mb-fill)] [--fan-size:32px] [--fan-step:10px] md:[--fan-size:40px] md:[--fan-step:12px]">
                    {covers.map((review, index) => {
                        const subject = reviewSubject(review)
                        return (
                            <span
                                key={review.id}
                                style={{ '--fan-i': index, zIndex: covers.length - index }}
                                className={`mb-fan-item overflow-hidden ${subject.imageShape === 'round' ? '!rounded-full' : ''}`}
                            >
                                <SubjectArt shape={subject.imageShape} name={subject.title} src={coverAt(subject.cover, 100)} photo={subject.photo} className="h-full w-full" />
                            </span>
                        )
                    })}
                </span>
                <span className="flex min-w-0 flex-1 items-center text-sm text-mb-text md:text-body">
                    <span className="min-w-0 truncate font-semibold">{authorName(actor.username)}</span>
                    {actor.operator && <OperatorBadge className="ml-1" />}{' '}
                    <span className="shrink-0 whitespace-nowrap">
                        {'\u00a0'}{phrase} <b className="font-semibold tabular-nums">{count}</b>
                    </span>
                </span>
                {/* 좁은 화면은 문구 자리를 남기려 글자 대신 흰 원 단추 모양 */}
                <span aria-hidden="true" className="flex shrink-0 items-center justify-center gap-1 text-sm font-semibold text-mb-text max-sm:h-8 max-sm:w-8 max-sm:rounded-full max-sm:bg-mb-bg">
                    <span className="max-sm:hidden">{open ? '접기' : '펼치기'}</span>
                    <ChevronDown className="mb-chevron-flip h-5 w-5" data-flipped={open || undefined} />
                </span>
            </button>
            <div id={panelId} className="mb-reveal" data-open={open || undefined} inert={!open}>
                <div className="min-h-0 overflow-hidden">
                    {opened && <div className="px-3.5 md:px-5"><FoldContext value={foldFromBottom}>{children}</FoldContext></div>}
                </div>
            </div>
        </div>
    )
}
