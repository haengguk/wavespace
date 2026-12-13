// 입력칸 공통 모양. 높이·여백은 쓰는 곳에서 덧붙임.
// 768px 미만은 16px: iOS Safari가 16px 미만 입력칸에 포커스할 때 화면을 확대하고 되돌리지 않음
export const FIELD_CLASS = 'w-full rounded-xl border border-mb-input-border bg-mb-surface px-3.5 text-base text-mb-text placeholder:text-mb-text-2 md:text-body'

// 작성·편집 화면의 입력칸 모양: 테두리 없는 회색 면, 포커스는 옅은 고리, 오류는 빨간 고리. 높이·여백은 쓰는 곳에서 덧붙임
export const SOFT_FIELD_CLASS = 'block w-full rounded-[12px] bg-mb-surface-2 px-3.5 text-base text-mb-text ring-1 ring-transparent transition-shadow placeholder:text-mb-text-2 focus:outline-none focus:ring-black/15 aria-[invalid=true]:ring-mb-danger md:text-body'
