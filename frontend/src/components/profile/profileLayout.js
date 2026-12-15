// 프로필 화면(내 프로필·다른 회원 프로필)의 폭과 거터. 상단 막대·홈과 좌우 끝선이 맞음
export const PROFILE_CONTAINER = 'mx-auto max-w-[1200px] px-5 md:px-10'

// 최애 4칸: md 미만은 2×2로 크게, 그 위는 한 줄
export const PROFILE_PICKS_GRID = 'grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-4 md:gap-4'

// 최근 활동: 휴대폰은 가로 스냅 캐러셀, sm부터 한 줄 격자. 최애보다 작은 커버로 두 줄이 겹쳐 보이지 않게
export const PROFILE_ACTIVITY_LIST = 'mb-scrollbar-none -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 scroll-px-5 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-6'

// 탭 줄의 밑선이 있어 바로 아래 줄 목록의 첫 선은 빼고 탭에 붙임(탭 패널의 위 여백 24px 상쇄)
export const PROFILE_FLUSH_FEED = '-mt-6 !border-t-0'
export const PROFILE_FLUSH_ROWS = '-mt-4 [&>li:first-child]:before:hidden'

// 좋아요한 곡·나중에 듣기 커버 격자
export const PROFILE_COVER_GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5'
