import { Button, ErrorNotice, Skeleton } from '../ui'

const CARD = 'mb-tile'

export function SectionTitle({ id, children }) {
    return <h2 id={id} className="text-xl font-semibold text-mb-text">{children}</h2>
}

// live=false: 같은 응답의 실패를 앞 구역에서 이미 알렸을 때(한 API가 여러 카드를 채우는 개요)
export function SectionError({ message, onRetry, live = true }) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <ErrorNotice live={live}>{message}</ErrorNotice>
            <Button variant="ghost" className="px-3" onClick={onRetry}>다시 시도</Button>
        </div>
    )
}

// 기간을 바꾸는 동안 이전 값은 자리를 지킨 채 흐려짐(.mb-results, /concerts와 같은 규칙)
export function Kept({ busy, className = '', children }) {
    return <div className={`mb-results ${className}`} aria-busy={busy}>{children}</div>
}

export function FlowSkeleton({ className = '' }) {
    return (
        <div className={`${CARD} p-4 md:p-5 ${className}`} aria-busy="true">
            <Skeleton width={96} />
            <Skeleton height={168} borderRadius={4} className="mt-3" />
        </div>
    )
}
