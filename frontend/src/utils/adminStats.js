export const RANGE_OPTIONS = [
    { key: '7', label: '7일' },
    { key: '30', label: '30일' },
    { key: '90', label: '90일' },
]
export const DEFAULT_RANGE = '30'

export const parseRange = (value) => (RANGE_OPTIONS.some((option) => option.key === value) ? value : DEFAULT_RANGE)

export const REVIEW_TARGET_LABELS = { SONG: '곡', ALBUM: '앨범', ARTIST: '아티스트' }
export const SIGNUP_METHOD_LABELS = { PASSWORD: '이메일', GOOGLE: '구글', NAVER: '네이버', KAKAO: '카카오' }
// 문장 안에 넣는 짧은 이름. 작업 화면 행 제목은 서버의 label(공연 동기화(KOPIS) 등)
export const JOB_LABELS = {
    CHART_SYNC: '차트 동기화',
    CATALOG_REVALIDATE: '곡 정보 재검증',
    RELEASE_SYNC: '신보 수집',
    ARTIST_IMAGE_SYNC: '아티스트 사진 수집',
    DIG_POOL_SYNC: '디깅 대표곡 수집',
    CATALOG_EXPAND: '곡 풀 확장',
    CONCERT_SYNC: '공연 동기화',
    WEEKLY_DIG: '주간 디깅 생성',
    TASTE_NEIGHBOR_SYNC: '취향 이웃 계산',
    SONG_VERSION_LINK: '같은 곡 묶기',
    REFRESH_TOKEN_CLEANUP: '로그인 토큰 정리',
    EMAIL_TOKEN_CLEANUP: '메일 토큰 정리',
    STATS_RETENTION: '통계 보관 정리',
    AVATAR_ORPHAN_CLEANUP: '프로필 사진 정리',
}

// 디깅 카드 출처. 관리 화면의 출처별 담음률 이름표
export const DIG_SOURCE_LABELS = {
    SIMILAR_ARTIST: '비슷한 아티스트',
    SIMILAR_OF_SIMILAR: '한 다리 건넌 아티스트',
    KNOWN_ARTIST: '아는 아티스트',
    FRIEND_RATING: '친구 평가',
    LIST_NEIGHBOR: '같은 리스트',
    GENRE_TOP: '장르 인기곡',
    GENRE_CHART: '장르 차트',
    GENRE_CATALOG: '같은 장르',
    CHART: '차트',
    LABEL_MATE: '같은 레이블',
    SUBGENRE_ARTIST: '같은 하위 장르',
    FAN_RATING: '팬 평가',
    TASTE_NEIGHBOR: '취향 이웃',
    CONCERT_ARTIST: '공연 아티스트',
}

// 비슷한 아티스트·같은 레이블·같은 장르 카드가 무엇에서 출발했는지. 담음률 목록은 이 순서로 붙여 둠
export const DIG_SEED_GROUP_LABELS = {
    SAVED: '담기에서',
    RATED: '평가·최애 등에서',
    ETC: '구분 없음',
}

// LocalDate 문자열은 UTC로 읽으면 하루 밀리므로 숫자만 떼어 씀
const dateParts = (value) => {
    const [year, month, day] = String(value).slice(0, 10).split('-').map(Number)
    return { year, month, day }
}

export const formatMonthDay = (value) => {
    if (!value) return ''
    const { month, day } = dateParts(value)
    return `${month}월 ${day}일`
}

// 2026-12-03T14:20:00 → 12월 3일 14:20
export const formatMonthDayTime = (value) => {
    if (!value) return ''
    const time = String(value).slice(11, 16)
    return time ? `${formatMonthDay(value)} ${time}` : formatMonthDay(value)
}

export const formatCount = (value) => Number(value ?? 0).toLocaleString('ko-KR')

// 적은 표본은 비율 대신 n/N
export const formatShare = ({ count, of, ratio }) => (ratio == null ? `${count}/${of}` : `${Math.round(ratio * 100)}%`)

// 파랑 농도 5단계. 바탕과 글자색은 admin.css의 --mb-heat-* 한 쌍
export const INTENSITY_STEPS = [0, 1, 2, 3, 4]
export const intensityStep = (share) => {
    if (!share || share <= 0) return 0
    if (share < 0.15) return 1
    if (share < 0.3) return 2
    if (share < 0.5) return 3
    return 4
}
export const intensityColor = (step) => `var(--mb-heat-${step})`
export const intensityInk = (step) => `var(--mb-heat-${step}-ink)`
