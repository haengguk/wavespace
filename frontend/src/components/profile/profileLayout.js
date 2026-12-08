// 프로필 화면(내 프로필·다른 회원 프로필)의 본문 폭. 머리 띠와 본문 구역이 같은 좌우 끝선을 쓰도록 한곳에서 정의
export const PROFILE_CONTAINER = 'mx-auto max-w-[920px] px-4 md:px-6'

// 최애 4칸: 모바일은 4열 1줄로 조밀하게, 데스크톱(sm+)은 기존 4열 여백 유지
export const PROFILE_PICKS_GRID = 'grid grid-cols-4 gap-2 sm:gap-4'

// 최근 활동: 모바일은 가로 스냅 캐러셀(스크롤바 숨김), 데스크톱(sm+)은 기존 4열 격자 유지
export const PROFILE_ACTIVITY_LIST = 'mb-scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 scroll-px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0'
