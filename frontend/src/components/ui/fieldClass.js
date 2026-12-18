// 입력칸 공통 모양. 높이·여백은 쓰는 곳에서 덧붙임.
// 768px 미만은 16px: iOS Safari가 16px 미만 입력칸에 포커스할 때 화면을 확대하고 되돌리지 않음.
// 포커스는 떨어진 바깥 테두리 대신 1px 테두리 + 안쪽 1px 그림자로 붙은 2px 진한 선. 칸 크기·글자 위치가 그대로이고 넘침을 자르는 창 안에서도 잘리지 않음
export const FIELD_CLASS = 'w-full rounded-xl border border-mb-input-border bg-mb-surface px-3.5 text-base text-mb-text ring-1 ring-inset ring-transparent transition-[border-color,box-shadow] placeholder:text-mb-text-2 focus:border-mb-text focus:outline-none focus:ring-mb-text aria-[invalid=true]:border-mb-danger aria-[invalid=true]:focus:border-mb-danger aria-[invalid=true]:focus:ring-mb-danger md:text-body'

// 회색 면 입력칸의 초점 고리. 그림자라 칸 크기와 글자 위치는 그대로이고, 두께가 아니라 색만 전환되도록 평소에도 투명한 2px 유지
export const SOFT_FOCUS_CLASS = 'ring-2 ring-transparent transition-shadow focus:outline-none focus:ring-mb-text'

// 작성·편집 화면의 입력칸 모양: 테두리 없는 회색 면, 포커스는 진한 2px 고리, 오류는 빨간 고리(포커스보다 우선). 높이·여백은 쓰는 곳에서 덧붙임.
export const SOFT_FIELD_CLASS = `block w-full rounded-[12px] bg-mb-surface-2 px-3.5 text-base text-mb-text ${SOFT_FOCUS_CLASS} placeholder:text-mb-text-2 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-mb-danger aria-[invalid=true]:focus:ring-2 md:text-body`

// 제목과 본문을 회색 면 하나에 함께 담는 칸. 누르면 커서만 보이고, 키보드로 옮기면 그 칸에만 안쪽 테두리(pointerFocus.js의 data-pointer-focus).
// 좌우 8px은 그 테두리와 글자 사이. 크기·높이는 쓰는 곳에서 덧붙임
export const CANVAS_FIELD_CLASS = 'block w-full rounded-[10px] border-0 bg-transparent px-2 text-mb-text placeholder:text-mb-text-2 focus-visible:outline-offset-[-2px]'

// 입력칸과 단추를 함께 담은 회색 면의 초점 고리. 안쪽 단추는 자기 초점 테두리가 있어 입력칸에 초점이 있을 때만 표시
export const SOFT_GROUP_FOCUS_CLASS = 'ring-2 ring-transparent transition-shadow has-[:is(input,textarea):focus]:ring-mb-text'
