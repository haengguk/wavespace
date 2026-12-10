// 검색 팔레트와 청크를 받는 동안의 대체 입력칸이 같은 자리·모양으로 보이도록 공유하는 틀
export const PALETTE_DIALOG = {
    variant: 'fullscreen',
    sizeClass: 'w-[min(640px,calc(100%-32px))]',
    className: 'mb-auto mt-[15vh] max-h-[calc(100dvh-15vh-16px)] overflow-hidden',
}

// 전체 탭 입력칸 안내. 대체 입력칸도 같은 글자로 시작
export const PALETTE_ALL_PLACEHOLDER = '앨범, 곡, 아티스트, 회원, 리스트 이름'

export const PALETTE_BODY_CLASS = 'flex max-h-[inherit] flex-col max-md:h-full max-md:pb-[env(safe-area-inset-bottom)] max-md:pt-[env(safe-area-inset-top)]'
// 포커스 고리는 입력칸 대신 돋보기·단추까지 감싼 입력 행에 표시. 창 위 가장자리에 붙어 바깥 고리는 잘리므로 안쪽(-2px) 배치
export const PALETTE_INPUT_ROW_CLASS = 'flex items-center gap-2 rounded-lg pl-4 pr-2 has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-[-2px] has-[input:focus-visible]:outline-mb-accent'
export const PALETTE_INPUT_CLASS = 'h-14 min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus-visible:outline-none'
export const PALETTE_CLOSE_CLASS = 'flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-body font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text md:w-11 md:px-0'
