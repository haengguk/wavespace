import { useNavigate } from 'react-router-dom'

// 카드 안 링크·단추·입력 요소는 각자 동작하도록 건너뜀
const INTERACTIVE = 'a, button, input, textarea, select, label, summary, [role="button"], [role="menuitem"], dialog'

// 카드 빈 곳을 눌러도 to로 이동하는 클릭 처리. 안쪽 요소마다 stopPropagation을 달지 않고 카드에서 한 번에 거름.
// 포털로 그린 팝오버(작성자 미리보기 등)의 클릭도 React 트리를 따라 올라오므로 카드 DOM 밖이면 무시.
// 글을 끌어 선택한 직후의 클릭은 이동하지 않고, Ctrl·Cmd 클릭은 새 탭
export function useCardLink(to) {
    const navigate = useNavigate()
    return (event) => {
        if (!to || event.defaultPrevented || event.button !== 0) return
        const card = event.currentTarget
        if (!card.contains(event.target)) return
        const interactive = event.target.closest(INTERACTIVE)
        if (interactive && card.contains(interactive)) return
        if (window.getSelection?.()?.toString()) return
        if (event.metaKey || event.ctrlKey) {
            window.open(to, '_blank', 'noopener')
            return
        }
        navigate(to)
    }
}
