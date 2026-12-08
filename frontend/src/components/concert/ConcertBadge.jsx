// 게시글 '새 글' 배지와 같은 코발트 워시. 상태도 색을 늘리지 않고 진하기로만 구별
export default function ConcertBadge({ strong = false, className = '', children }) {
    const tone = strong ? 'bg-mb-accent text-white' : 'bg-mb-accent-soft text-mb-accent-text'
    return (
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-sm font-semibold leading-5 ${tone} ${className}`}>
            {children}
        </span>
    )
}
