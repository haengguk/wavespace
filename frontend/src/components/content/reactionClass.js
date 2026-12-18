// 좋아요·댓글·링크 복사처럼 한 줄에 놓이는 반응 단추의 공통 모양. 보이는 높이 36px, 눌리는 높이 44px
export const REACTION = "mb-press relative inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"

// 리뷰 상세의 반응. 글을 다 읽은 자리의 행동이라 채운 알약. 보이는 높이 40px, 눌리는 높이 44px. 면과 글자색은 쓰는 쪽에서 지정
export const REACTION_PILL = "mb-press relative inline-flex h-10 items-center gap-1.5 rounded-full px-3 sm:px-4 text-sm font-semibold before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-['']"
export const REACTION_PILL_IDLE = 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3'

// 목록의 반응(아이콘 + 숫자). 올리면 옅은 알약 면. 보이는 높이 32px, 눌리는 높이 44px
export const REACTION_QUIET = "mb-press relative inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm tabular-nums before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:bg-black/[0.05] hover:text-mb-text"
