import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListPlus, Star } from 'lucide-react'
import { loadQuickReviewDialog, preloadQuickReview } from '../../utils/quickReview'
import { Avatar } from '../ui'
import { selectHomePrompt } from './homePrompts'

// 메뉴바 + 단추와 같은 조각을 나눠 씀. 홈 진입 때는 받지 않고 누를 때(포인터·초점이 오면 미리) 받음
const QuickReviewDialog = lazy(loadQuickReviewDialog)

const ACTION_CLASS = "mb-tap relative flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-mb-text before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2"

// 홈 맨 위 기록 시작점. 입력처럼 보이는 단추와 평가 단추 모두 곡·앨범을 골라 바로 평가하는 창을 엶
export default function HomeComposer({ username, avatarPath }) {
    const [mountedAt] = useState(() => new Date())
    const [open, setOpen] = useState(false)
    const prompt = selectHomePrompt(mountedAt, username)

    return (
        <section aria-label="기록 시작" className="rounded-lg border border-mb-border/80 bg-mb-surface px-3.5 pb-1.5 pt-3 sm:px-4 sm:pb-2 sm:pt-3.5">
            <div className="flex items-center gap-2.5 sm:gap-3">
                <Avatar name={username} path={avatarPath} size={36} />
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    onPointerEnter={preloadQuickReview}
                    onFocus={preloadQuickReview}
                    aria-haspopup="dialog"
                    className="mb-tap relative flex h-10 min-w-0 flex-1 items-center rounded-full bg-mb-bg px-3.5 text-left text-sm text-mb-text-2 before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-[''] hover:text-mb-text sm:text-body"
                >
                    <span className="truncate">{prompt}</span>
                </button>
            </div>
            <div className="mt-2.5 flex gap-1.5 border-t border-mb-border/80 pt-1.5">
                <button type="button" onClick={() => setOpen(true)} onPointerEnter={preloadQuickReview} onFocus={preloadQuickReview} aria-haspopup="dialog" className={ACTION_CLASS}>
                    <Star className="h-4 w-4 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                    곡·앨범 평가하기
                </button>
                <Link to="/lists/new" className={ACTION_CLASS}>
                    <ListPlus className="h-4 w-4 text-mb-accent-text" aria-hidden="true" />
                    새 리스트 만들기
                </Link>
            </div>
            {open && (
                <Suspense fallback={null}>
                    <QuickReviewDialog onClose={() => setOpen(false)} />
                </Suspense>
            )}
        </section>
    )
}
