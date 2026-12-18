import { digPickParams } from '../../api/dig'
import { SESSION_CLEARED_EVENT } from '../../utils/authChannel'
import { todayIso } from '../../utils/listenDate'

// 마지막에 하던 디깅 한 판. 화면을 떠났다 돌아와도 멈춘 카드부터 이어 듣도록 이 탭에서 그날만 기억.
// 이번 주 디깅은 서버가 진행을 기억하므로 제외
const KEY = 'wavespace_dig_resume'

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
if (typeof window !== 'undefined') window.addEventListener(SESSION_CLEARED_EVENT, clearDigResume)
