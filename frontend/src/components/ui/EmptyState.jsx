import Button from './Button'

// titleAs: 제목 요소. 상세 화면의 오류·없음 상태는 'h1'로 넘겨 경로 이동 초점(RouteFocus)이 닿게 함.
// 제목 태그의 기본 줄 간격·자간은 상속으로 되돌려 p와 같은 모양 유지
export default function EmptyState({ icon, title, description, actionLabel, onAction, actionTo, className = '', titleAs: Title = 'p', role }) {
    const headingReset = Title === 'p' ? '' : ' leading-[inherit] tracking-[inherit] [text-wrap:inherit]'
    return (
        <div role={role} className={`flex flex-col items-center rounded-lg border border-dashed border-mb-border bg-mb-surface px-4 py-10 text-center ${className}`}>
            {icon && (
                <div aria-hidden="true" className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text-2">
                    {icon}
                </div>
            )}
            <Title className={`font-semibold text-mb-text${headingReset}`}>{title}</Title>
            {description && <p className="mt-1 text-sm text-mb-text-2">{description}</p>}
            {actionLabel && (
                <Button className="mt-4" to={actionTo} onClick={onAction}>{actionLabel}</Button>
            )}
        </div>
    )
}
