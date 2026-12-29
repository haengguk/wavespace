import { flushSync } from 'react-dom'

// --mb-dur-4·--mb-dur-2, --mb-ease-enter·--mb-ease-standard와 같은 값
const ROW_MS = 250
const FADE_MS = 150
const EASE_ENTER = 'cubic-bezier(0, 0, 0.15, 1)'
const EASE_STANDARD = 'cubic-bezier(0.35, 0, 0.35, 1)'

const sliding = new WeakMap()

const canMove = (node) => Boolean(node?.animate) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 화면이 가려져 애니메이션이 멈춰도 다음 처리로 넘어가도록 시간으로도 끝냄
const finish = (animation, ms) => Promise.race([
    animation.finished.catch(() => {}),
    new Promise((resolve) => { window.setTimeout(resolve, ms + 100) }),
])

const FOLDED = { height: 0, paddingTop: 0, paddingBottom: 0, borderTopWidth: 0, borderBottomWidth: 0, opacity: 0, overflow: 'clip' }
const unfolded = (node) => {
    const { paddingTop, paddingBottom, borderTopWidth, borderBottomWidth } = getComputedStyle(node)
    return { height: `${node.offsetHeight}px`, paddingTop, paddingBottom, borderTopWidth, borderBottomWidth, opacity: 1, overflow: 'clip' }
}

// 지울 때 접을 줄. 아래에 접은 묶음이 딸린 항목은 묶음이 함께 닫히지 않도록 리뷰 부분(data-feed-row)만
export const feedRowOf = (node) => node?.closest('[data-feed-row], li')

// 방금 더한 줄: 자리가 열리며 나타남
export function openRow(node) {
    if (!canMove(node)) return
    node.animate([FOLDED, unfolded(node)], { duration: ROW_MS, easing: EASE_ENTER })
}

// 지울 줄: 흐려지며 접힘. 끝난 뒤 목록에서 빼도록 Promise를 돌려주고, 그때까지 접힌 채로 둠
export async function closeRow(node) {
    if (!canMove(node)) return
    await finish(node.animate([unfolded(node), FOLDED], { duration: ROW_MS, easing: EASE_STANDARD, fill: 'forwards' }), ROW_MS)
}

// 격자에서 뺄 칸: 그 자리에서 흐려짐. 빈자리는 이어서 slideItems가 메움
export async function fadeItem(node) {
    if (!canMove(node)) return
    await finish(node.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.96)' }], { duration: FADE_MS, easing: EASE_STANDARD, fill: 'forwards' }), FADE_MS)
}

// change로 순서나 개수를 바꾸고, 남은 항목은 원래 자리에서 새 자리로 미끄러짐.
// 격자에서 윗줄·아랫줄로 넘어간 칸은 다른 칸을 가로지르지 않도록 새 자리에서 나타남
export function slideItems(list, change) {
    if (!canMove(list)) {
        change()
        return
    }
    const before = new Map([...list.children].map((node) => [node, node.getBoundingClientRect()]))
    before.forEach((_, node) => sliding.get(node)?.cancel())
    flushSync(change)
    for (const node of list.children) {
        const from = before.get(node)
        const to = node.getBoundingClientRect()
        const x = from ? from.left - to.left : 0
        const y = from ? from.top - to.top : 0
        if (from && Math.abs(x) < 1 && Math.abs(y) < 1) continue
        const appears = !from || (Math.abs(x) >= 1 && Math.abs(y) >= 1)
        const start = appears
            ? { opacity: 0, transform: 'scale(0.96)' }
            // 위아래로 엇갈리는 줄끼리 글자가 겹쳐 보이지 않도록 바탕을 채움
            : { transform: `translate(${x}px, ${y}px)`, ...(y !== 0 && { backgroundColor: 'var(--mb-bg)' }) }
        const end = appears ? { opacity: 1, transform: 'none' } : { ...start, transform: 'none' }
        sliding.set(node, node.animate([start, end], { duration: ROW_MS, easing: EASE_STANDARD }))
    }
}
