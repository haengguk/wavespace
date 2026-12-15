import { Button } from '../ui'

// 글로 남긴 리뷰가 없을 때의 낮은 한 줄 타일. 왼쪽 안내, 오른쪽 리뷰 쓰기
export default function ReviewPrompt({ title, description, actionLabel, onAction, className = '' }) {
    return (
        <div className={`mb-tile flex flex-col items-start gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:py-3 sm:pl-6 sm:pr-3 ${className}`}>
            <p className="min-w-0 text-body text-mb-text-2">
                <span className="font-semibold text-mb-text">{title}</span>
                {description && <> {description}</>}
            </p>
            <Button className="shrink-0" onClick={onAction}>{actionLabel}</Button>
        </div>
    )
}
