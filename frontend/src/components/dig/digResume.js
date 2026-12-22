import { digPickParams } from '../../api/dig'
import { SESSION_CLEARED_EVENT } from '../../utils/authChannel'
import { todayIso } from '../../utils/listenDate'

// 마지막에 하던 디깅 한 판. 화면을 떠났다 돌아와도 멈춘 카드부터 이어 듣도록 이 탭에서 그날만 기억.
// 이번 주 디깅은 서버가 진행을 기억하므로 제외
const KEY = 'wavespace_dig_resume'
// 홈이 미리 골라 둔 내 취향 한 판. 홈에 보인 커버의 곡부터 시작하고, 새 탭을 열어도 다시 고르지 않도록 이 기기에서 그날만 기억
const PREPARED_KEY = 'wavespace_dig_prepared'

export function saveDigResume(userId, { seed, genre, familiarity, session, index, judgments }) {
    if (!userId) return
    const record = {
        userId,
        day: todayIso(),
        seed: seed || '',
        genre,
        familiarity,
        session,
        index,
        judgments: judgments.map(({ card, action, rating }) => ({ id: card.song.itunesTrackId, action, rating })),
    }
    try {
        sessionStorage.setItem(KEY, JSON.stringify(record))
    } catch {
        // 저장하지 못하면 돌아왔을 때 처음부터 시작할 뿐이라 그대로 진행
    }
    // 어떤 판이든 듣기 시작하면 미리 고른 판에 방금 판단한 곡이 남을 수 있어 비움
    clearPreparedDig()
}

export function savePreparedDig(userId, session) {
    if (!userId) return
    try {
        // requested는 디깅 화면이 받은 판과 같은 모양. 없으면 조건을 바꿔도 새로 받는 중인지 알 수 없음
        const record = { userId, day: todayIso(), session: { ...session, requested: { genre: '', familiarity: '' } } }
        localStorage.setItem(PREPARED_KEY, JSON.stringify(record))
    } catch {
        // 저장하지 못하면 디깅 화면이 새로 고를 뿐이라 그대로 진행
    }
}

function clearPreparedDig() {
    try {
        localStorage.removeItem(PREPARED_KEY)
    } catch {
        // 저장소가 막힌 브라우저에는 남은 기록도 없음
    }
}

// 하던 판과 같은 모양. 없거나 다른 회원·지난 날짜의 것이면 null
export function readPreparedDig(userId) {
    try {
        const record = JSON.parse(localStorage.getItem(PREPARED_KEY))
        if (!userId || record?.userId !== userId || record.day !== todayIso() || !record.session?.cards?.length) return null
        return { seed: '', genre: '', familiarity: '', session: record.session, index: 0, judgments: [] }
    } catch {
        return null
    }
}

// 지금 '/dig'를 열면 나올 곡들. 하던 판이 먼저이고, 받아 둔 판이 없으면 null
export function nextDigSongs(userId) {
    const record = readDigResume(userId) ?? readPreparedDig(userId)
    return record ? record.session.cards.slice(record.index).map((card) => card.song) : null
}

export function clearDigResume() {
    try {
        sessionStorage.removeItem(KEY)
    } catch {
        // 저장소가 막힌 브라우저에는 남은 기록도 없음
    }
}

// 이어 들을 판이 없거나 다른 회원·지난 날짜의 것이면 null
export function readDigResume(userId) {
    try {
        const record = JSON.parse(sessionStorage.getItem(KEY))
        const cards = record?.session?.cards
        if (!userId || record?.userId !== userId || record.day !== todayIso() || !cards?.[record.index]) return null
        const cardOf = new Map(cards.map((card) => [card.song.itunesTrackId, card]))
        return {
            ...record,
            judgments: record.judgments.map(({ id, ...entry }) => ({ ...entry, card: cardOf.get(id) })).filter((entry) => entry.card),
        }
    } catch {
        return null
    }
}

// 조건까지 담은 주소. 조건 없는 내 취향이면 '/dig'
export function digResumePath({ seed, genre, familiarity }) {
    const query = new URLSearchParams(seed ? { seed } : digPickParams({ genre, familiarity })).toString()
    return query ? `/dig?${query}` : '/dig'
}

// 로그아웃 뒤 다른 회원에게 남지 않도록 비움
if (typeof window !== 'undefined') {
    window.addEventListener(SESSION_CLEARED_EVENT, () => {
        clearDigResume()
        clearPreparedDig()
    })
}
