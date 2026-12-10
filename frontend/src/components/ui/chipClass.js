// 필터 칩. 선택은 검정 면, 미선택은 회색 채움. 보이는 높이 36px, 눌림 영역은 가상 요소로 44px
export const CHIP_BASE = "mb-chip mb-tap relative inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']"

export const chipClass = (on) => `${CHIP_BASE} ${on ? 'bg-mb-accent text-white hover:bg-mb-accent-hover' : 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3'}`
