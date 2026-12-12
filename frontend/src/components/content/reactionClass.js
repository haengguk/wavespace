// 좋아요·댓글·링크 복사처럼 한 줄에 놓이는 반응 단추의 공통 모양. 보이는 높이 36px, 눌리는 높이 44px
export const REACTION = "mb-press relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2"

// 목록의 반응(아이콘 + 숫자). 글자 높이만 차지해 위 글과 왼쪽 선을 맞추고, 눌림 영역만 사방으로 넓혀 44px를 채움
export const REACTION_QUIET = "mb-press relative inline-flex h-5 items-center gap-1.5 text-sm tabular-nums before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:text-mb-text"
