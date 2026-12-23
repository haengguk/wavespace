import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

// 24px 제목 왼쪽, 회색 '모두 보기 ›' 오른쪽. 보이는 높이는 글자 높이 그대로 두고 가상 요소로 눌림 영역만 44px.
// context는 화면에는 보이지 않고 제목 앞에 읽히는 말. 초점이 제목으로 옮겨질 때 무엇의 '리뷰 4'인지 들리게 함
// count는 탭의 개수와 같은 뮤트 숫자. 아직 모르면(null) 생략
// sub는 한 섹션 안의 작은 묶음 제목(h3, 20px). small은 24px 화면 제목(PageHead) 바로 아래 섹션이라 크기만 20px로 낮춘 h2
export default function SectionHeader({ title, context, count, to, state, onMore, moreLabel = '모두 보기', action, sub = false, small = false, className = '' }) {
    const Heading = sub ? 'h3' : 'h2'
    const label = `${title} ${moreLabel}`
    const moreClass = "mb-more relative inline-flex shrink-0 items-center gap-0.5 text-title font-medium text-mb-text-2 transition-colors hover:text-mb-text before:absolute before:-inset-y-3 before:inset-x-0 before:content-['']"
    const more = (
        <>
            {moreLabel}
            <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
        </>
    )

    return (
        <div className={`mb-4 flex items-end justify-between gap-3 ${className}`}>
            <Heading className={`${sub || small ? 'text-section' : 'text-headline-sm'} font-bold tracking-[-0.02em] text-mb-text`}>
                {context && <><span className="sr-only">{context}</span>{' '}</>}
                {title}
                {count != null && <>{' '}<span className="font-medium text-mb-text-2">{count.toLocaleString()}</span></>}
            </Heading>
            {(action || to || onMore) && (
                <div className="flex shrink-0 items-center gap-3">
                    {action}
                    {to && <Link to={to} state={state} className={moreClass} aria-label={label}>{more}</Link>}
                    {!to && onMore && <button type="button" onClick={onMore} className={moreClass} aria-label={label}>{more}</button>}
                </div>
            )}
        </div>
    )
}
