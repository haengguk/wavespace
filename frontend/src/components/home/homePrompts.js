const MS_PER_DAY = 86_400_000

// 시작 시각 오름차순. 00시대는 밤(22시~) 구간으로 이어짐
export const TIME_PROMPTS = [
    {
        from: 1,
        texts: [
            '깊은 새벽엔 무엇을 듣고 있나요?',
            '잠 안 오는 밤에 듣는 곡이 있나요?',
            '새벽에 혼자 듣는 앨범이 있나요?',
            '이 시간에 유독 생각나는 곡이 있나요?',
        ],
    },
    {
        from: 5,
        texts: [
            '아침을 연 음악은 무엇이었나요?',
            '오늘 첫 곡으로 무엇을 들었나요?',
            '아침에 꺼내 들은 앨범이 있나요?',
            '아침부터 생각난 노래가 있나요?',
        ],
    },
    {
        from: 11,
        texts: [
            '점심시간엔 무엇을 들었나요?',
            '잠시 쉬며 들은 음악이 있나요?',
            '오전에 제일 좋았던 곡은 무엇인가요?',
            '한낮에 귀에 꽂힌 노래가 있나요?',
        ],
    },
    {
        from: 14,
        texts: [
            '오후엔 무엇을 듣고 있나요?',
            '나른한 오후를 깨운 곡이 있나요?',
            '지금 틀어 둔 앨범은 무엇인가요?',
            '오후 내내 반복해 들은 곡이 있나요?',
        ],
    },
    {
        from: 18,
        texts: [
            '오늘 저녁엔 무엇을 들었나요?',
            '하루를 마무리하며 듣는 곡이 있나요?',
            '오늘 가장 좋았던 음악을 남겨 볼까요?',
            '저녁에 다시 찾은 앨범이 있나요?',
        ],
    },
    {
        from: 22,
        texts: [
            '잠들기 전 무엇을 듣고 있나요?',
            '오늘의 마지막 곡은 무엇인가요?',
            '밤에 들으면 더 좋은 곡이 있나요?',
            '하루가 끝나기 전 남길 평가가 있나요?',
        ],
    },
]

export const COMMON_PROMPTS = [
    '요즘 계속 손이 가는 곡이 있나요?',
    '최근 새로 발견한 음악이 있나요?',
    '지금 머릿속에 맴도는 노래가 있나요?',
    '별점을 남겨 두고 싶은 앨범이 있나요?',
]

const mod = (value, divisor) => ((value % divisor) + divisor) % divisor

const hashUsername = (username) => {
    if (!username) return 0
    let hash = 0
    for (let i = 0; i < username.length; i += 1) {
        hash = (hash * 31 + username.charCodeAt(i)) >>> 0
    }
    return hash
}

// 현지 달력 기준 일수. 서머타임과 연도 경계 영향 없음
const localDayIndex = (date) => Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY,
)

const slotIndexForHour = (hour) => {
    const index = TIME_PROMPTS.findLastIndex((slot) => hour >= slot.from)
    return index === -1 ? TIME_PROMPTS.length - 1 : index
}

// 날짜 순환에 사용자·시간대 오프셋을 더해 하루 동안은 고정하되 사용자마다 다른 문구 선택.
// 시간대 문구 4회마다 공통 문구 1회를 섞어 노출.
export const selectHomePrompt = (date, username = '') => {
    const slotIndex = slotIndexForHour(date.getHours())
    const slot = TIME_PROMPTS[slotIndex]
    const cycleLength = slot.texts.length + 1
    const step = localDayIndex(date) + hashUsername(username) + slotIndex
    const phase = mod(step, cycleLength)

    if (phase < slot.texts.length) {
        return slot.texts[phase]
    }
    const commonIndex = mod(Math.floor(step / cycleLength), COMMON_PROMPTS.length)
    return COMMON_PROMPTS[commonIndex]
}
