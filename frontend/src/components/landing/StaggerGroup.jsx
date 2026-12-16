import useReveal, { useStackedReveal } from './useReveal'

// 묶음이 화면에 들어오면 안의 `lv-st` 요소가 `--i` 순서대로 80ms 간격으로 떠오름(제목 → 본문 → 단추, 목록 칸).
// 세로로 쌓이는 폭에서는 요소마다 화면에 들어올 때 떠오름(useStackedReveal).
// 묶음이 이미 보인 뒤 새로 붙는 요소(탭을 바꿔 다시 그린 패널 등)는 전환 없이 바로 보임
export default function StaggerGroup({ as = 'div', immediate = false, className = '', children, ...rest }) {
    const Tag = as
    const [ref, shown] = useReveal({ immediate })
    useStackedReveal(ref, shown, immediate)
    return (
        <Tag ref={ref} data-in={shown || undefined} className={`lv-stagger ${className}`} {...rest}>
            {children}
        </Tag>
    )
}
