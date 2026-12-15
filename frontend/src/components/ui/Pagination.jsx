import { useSyncExternalStore } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const NARROW_QUERY = '(max-width: 479px)'

const subscribe = (callback) => {
    const query = window.matchMedia(NARROW_QUERY)
    query.addEventListener('change', callback)
    return () => query.removeEventListener('change', callback)
}
const isNarrow = () => window.matchMedia(NARROW_QUERY).matches

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index)

// 번호 칸 수(slots)를 넘지 않게 처음·끝 쪽은 이어서, 가운데는 현재 페이지 앞뒤만 보이고 나머지는 … 표시
function pageItems(current, total, slots) {
    if (total <= slots) return range(1, total)
    if (current <= Math.ceil(slots / 2)) return [...range(1, slots - 2), 'end', total]
    if (current > total - Math.ceil(slots / 2)) return [1, 'start', ...range(total - (slots - 3), total)]
    const middle = slots - 4
    const first = current - Math.floor((middle - 1) / 2)
    return [1, 'start', ...range(first, first + middle - 1), 'end', total]
}

const SLOT = "relative flex h-11 w-10 shrink-0 items-center justify-center rounded-lg before:absolute before:-inset-x-0.5 before:inset-y-0 before:content-[''] sm:w-11"

// SEED Design 페이지네이션 기준: 화살표 포함 9칸(480px 미만 7칸) 고정, 처음·끝 화살표 자리는 빈칸으로 남겨 버튼 위치 유지
export default function Pagination({ page, totalPages, onChange, label = '페이지' }) {
    const narrow = useSyncExternalStore(subscribe, isNarrow, () => false)
    if (totalPages <= 1) return null
    const items = pageItems(page, totalPages, narrow ? 5 : 7)

    return (
        <nav aria-label={label} className="flex justify-center">
            <ul className="flex items-center gap-0.5 sm:gap-1">
                <li>
                    {page > 1 ? (
                        <button type="button" onClick={() => onChange(page - 1)} aria-label="이전 페이지" className={`${SLOT} mb-press text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text`}>
                            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                        </button>
                    ) : <span className={SLOT} aria-hidden="true" />}
                </li>
                {items.map((item) => (
                    <li key={item}>
                        {typeof item === 'number' ? (
                            <button
                                type="button"
                                onClick={() => onChange(item)}
                                aria-current={item === page ? 'page' : undefined}
                                aria-label={`${item}페이지`}
                                className={`${SLOT} mb-press text-title font-semibold ${item === page ? 'bg-mb-accent text-white' : 'text-mb-text hover:bg-mb-surface-2'}`}
                            >
                                {item}
                            </button>
                        ) : (
                            <span className={`${SLOT} text-mb-text-2`} aria-hidden="true">…</span>
                        )}
                    </li>
                ))}
                <li>
                    {page < totalPages ? (
                        <button type="button" onClick={() => onChange(page + 1)} aria-label="다음 페이지" className={`${SLOT} mb-press text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text`}>
                            <ChevronRight className="h-5 w-5" aria-hidden="true" />
                        </button>
                    ) : <span className={SLOT} aria-hidden="true" />}
                </li>
            </ul>
        </nav>
    )
}
