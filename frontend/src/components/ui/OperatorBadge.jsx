// 이름 바로 옆에서 Wavespace 운영자 계정임을 알리는 글자 표시. 이름과 사진은 흉내 낼 수 있어, 서버가 운영자로 알려 준 글에만 그림.
// 색 머리 위에서는 onCover로 머리 단추와 같은 색을 써 어떤 커버 색에서도 읽히게 함
export default function OperatorBadge({ onCover = false, className = '' }) {
    const tone = onCover ? 'bg-mb-head-btn text-mb-head-btn-ink' : 'bg-mb-accent text-mb-accent-ink'
    return (
        <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold no-underline ${tone} ${className}`}>
            운영자
        </span>
    )
}
