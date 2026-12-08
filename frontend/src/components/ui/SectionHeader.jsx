import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

export default function SectionHeader({ title, to, state, onMore, moreLabel = '더 보기', action, className = '' }) {
    const heading = <h2 className="text-xl font-semibold text-mb-text">{title}</h2>
    const label = `${title} ${moreLabel}`
    // 보이는 높이는 28px 그대로 두고 가상 요소로 눌림 영역만 44px로 넓힌다.
    const tapClass = "mb-more relative inline-flex items-center gap-1 before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']"
    const chevron = <ChevronRight className="mb-more-arrow h-5 w-5 text-mb-text-2" aria-hidden="true" />

    let content = heading
    if (to) {
        content = (
            <Link to={to} state={state} className={tapClass} aria-label={label}>
                {heading}
                {chevron}
            </Link>
        )
    } else if (onMore) {
        content = (
            <button type="button" onClick={onMore} className={tapClass} aria-label={label}>
                {heading}
                {chevron}
            </button>
        )
    }

    return (
        <div className={`mb-3 flex items-center justify-between gap-2 ${className}`}>
            {content}
            {action}
        </div>
    )
}
