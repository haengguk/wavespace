// 필터 칩. 선택은 검정 면, 미선택은 회색 채움. 보이는 높이 36px, 눌림 영역은 가상 요소로 44px.
// 선택 글자는 강조 글자색. 커버 색 바탕(디깅 등)에서 강조 면이 흰색으로 뒤집혀도 글자가 묻히지 않음
export const CHIP_BASE = "mb-chip mb-tap relative inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']"

export const chipClass = (on) => `${CHIP_BASE} ${on ? 'bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover' : 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3'}`
