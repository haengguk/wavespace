// 곡·앨범·아티스트 머리의 공통 글자 줄. 세로가 낮은 화면(200% 확대, 가로로 든 휴대폰)에서는
// 제목·평점·주 단추가 첫 화면에 들도록 글자와 간격을 한 단계 줄이고, 폭이 되면 커버 옆 왼쪽 정렬
export const HEAD_TITLE = 'text-display-md font-extrabold leading-[1.06] tracking-[-0.04em] text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] md:text-display-xl [@media(max-height:500px)]:text-display-sm'
export const HEAD_ARTIST = 'mb-more mt-3 inline-flex min-w-0 max-w-full items-center gap-1 rounded text-section font-bold text-mb-text [overflow-wrap:anywhere] hover:underline [&>svg]:shrink-0 md:text-headline-sm [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-section'
export const HEAD_META = 'mt-2 text-body text-mb-text-2 md:text-lead [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-body'
// 평점이 오기 전에도 줄 높이를 잡아 아래 단추가 밀리지 않게 함
export const HEAD_SCORE = 'mt-5 flex min-h-8 flex-wrap items-center justify-center gap-x-3 gap-y-1 md:justify-start [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:min-[480px]:justify-start'
// 동작 줄의 알약 단추. 휴대폰은 두 개가 폭을 나눠 채움
export const HEAD_PILL = 'flex-1 max-md:px-4 md:min-w-[132px] md:flex-none [@media(max-height:500px)]:min-[480px]:flex-none'
