// 흰 바탕 헤어라인 줄 목록의 한 줄(li). 위 선은 줄마다 하나(::before), 마지막 줄만 아래에도 하나(::after).
// ::after는 마지막 줄에만. 다른 줄에서 건드리면 격자 줄에 빈 칸이 생겨 커짐
export const ROW_RULE = [
    'relative -mx-2 px-2',
    "before:pointer-events-none before:absolute before:inset-x-2 before:top-0 before:h-px before:bg-mb-border before:content-['']",
    "last:after:pointer-events-none last:after:absolute last:after:inset-x-2 last:after:bottom-0 last:after:h-px last:after:bg-mb-border last:after:content-['']",
].join(' ')

// 올린 줄의 색. 줄과 같은 회색인 안쪽 단추(팔로우·재생)가 묻히지 않도록 그동안 안쪽 채움을 한 단계 진하게(.mb-tile과 같은 방식)
export const ROW_HOVER = 'hover:bg-[var(--mb-fill)] hover:[--mb-surface-2:var(--mb-fill-strong)] hover:[--mb-surface-3:var(--mb-fill-deep)]'

// 줄 전체가 눌리는 줄. 올리면 회색으로 채우고, 둥근 면이 선에 잘려 보이지 않게 위아래 선을 감춤.
// 앞줄의 hover를 보는 변형은 Tailwind의 hover:가 아니라 마우스 기기 조건을 직접 붙임
export const ROW_LINE = [
    ROW_RULE,
    'rounded-[10px]',
    ROW_HOVER,
    'hover:before:opacity-0 last:hover:after:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:[li:hover+&]:before:opacity-0',
].join(' ')

// 줄 전체를 덮는 제목 링크. 줄 안의 다른 링크·버튼은 relative z-10으로 위층에
export const ROW_LINK = "after:absolute after:inset-0 after:rounded-[10px] after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-mb-accent"
