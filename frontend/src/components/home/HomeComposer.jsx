import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListPlus, Star } from 'lucide-react'
import { loadQuickReviewDialog, preloadQuickReview } from '../../utils/quickReview'
import { selectHomePrompt } from './homePrompts'

// 메뉴바 + 단추와 같은 조각을 나눠 씀. 홈 진입 때는 받지 않고 누를 때(포인터·초점이 오면 미리) 받음
const QuickReviewDialog = lazy(loadQuickReviewDialog)

// 홈 머리 왼쪽. 시간대 질문이 화면 제목이고, 칸 전체가 곡·앨범을 골라 바로 평가하는 창을 여는 단추 하나
export default function HomeComposer({ username }) {
    const [mountedAt] = useState(() => new Date())
    const [open, setOpen] = useState(false)

    return (
        <section aria-label="기록 시작" className="min-w-0">
            <h1 className="text-balance text-display-sm font-extrabold leading-[1.15] tracking-[-0.04em] lg:text-display-lg xl:text-[3.5rem] xl:leading-[1.1]">
                {selectHomePrompt(mountedAt, username)}
            </h1>
            <button
                type="button"
                onClick={() => setOpen(true)}
                onPointerEnter={preloadQuickReview}
                onFocus={preloadQuickReview}
                aria-haspopup="dialog"
                // 머리 색과 상관없이 흰 입력칸이라 안쪽은 본문 색(mb-paper), 초점 고리만 머리 글자색
                className="mb-paper mb-tap group mt-5 flex h-14 w-full max-w-[520px] items-center gap-3 rounded-full bg-mb-surface pl-[18px] pr-1.5 text-left shadow-[inset_0_0_0_1px_rgba(17,17,17,0.08)] focus-visible:outline-mb-on-cover lg:mt-8 lg:h-[60px] lg:pl-[22px] lg:pr-2"
            >
                <span className="min-w-0 flex-1 truncate text-body font-medium text-mb-text-2">방금 들은 곡 평가하기</span>{' '}
                <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-mb-accent px-4 text-title font-semibold text-mb-accent-ink transition-colors group-hover:bg-[color-mix(in_srgb,var(--mb-accent)_88%,var(--mb-accent-ink))]">
                    <Star className="h-4 w-4 fill-current max-[379px]:hidden" aria-hidden="true" />
                    바로 평가하기
                </span>
            </button>
            {/* lg 미만은 첫 화면을 평가와 디깅에 쓰고, 리스트는 본문 맨 위 바로가기로 */}
            <Link
                to="/lists/new"
                className="mb-tap relative -ml-2.5 mt-3 hidden h-10 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-mb-on-cover-2 transition-colors before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-[''] hover:bg-mb-on-cover-hover hover:text-mb-on-cover lg:inline-flex"
            >
                <ListPlus className="h-4 w-4" aria-hidden="true" />
                새 리스트 만들기
            </Link>
            {open && (
                <Suspense fallback={null}>
                    <QuickReviewDialog onClose={() => setOpen(false)} />
                </Suspense>
            )}
        </section>
    )
}
