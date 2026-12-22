import { genreLabel } from '../../utils/genreLabel'
import { withAndParticle, withObjectParticle } from '../../utils/korean'
import { formatRating } from '../../utils/rating'

// 시드 아티스트를 알게 된 경로. 평가는 실제 별점을 붙임
const seedPhrase = (reason) => {
    const name = reason.seedArtist?.name
    switch (reason.seedKind) {
        case 'RATING':
            return reason.rating != null ? `${formatRating(reason.rating)}점을 준 ${name}` : `높게 평가한 ${name}`
        case 'PICK':
            return `최애로 고른 ${name}`
        case 'LISTEN_LATER':
            return `나중에 듣기에 담은 ${name}`
        case 'DIG_SAVE':
            return `디깅에서 담은 ${name}`
        default:
            return name
    }
}

// 카드의 추천 근거 한 줄을 글자 조각과 사람 조각({ userId, username })으로. 화면은 사람 조각을 프로필 링크로 그림.
// 서버가 준 실제 근거로만 조립하고, 재료가 없으면 지어내지 않고 빈 목록.
// 주간 디깅은 고를 당시의 근거가 그 사이 비면(탈퇴·비공개 리스트 등) 빈 값 대신 묶음에 고른 곡이라고만 씀.
// 직접 고르기의 장르는 사용자가 고른 장르라 "선호 장르"를 붙이지 않음
export function digReasonParts(card, { picked = false, weekly = false } = {}) {
    const parts = reasonParts(card, picked)
    if (parts.length > 0) return parts
    return weekly ? ['이번 주 디깅에 고른 곡'] : []
}

export function digReasonText(card, options) {
    return digReasonParts(card, options)
        .map((part) => (typeof part === 'string' ? part : part.username ?? part.title))
        .join('')
}

function reasonParts(card, picked) {
    const reason = card.reason || {}
    switch (card.source) {
        case 'FRIEND_RATING':
            return peopleParts(reason, '')
        case 'TASTE_NEIGHBOR': {
            // 주간 디깅에서 그 사이 이웃 목록에서 빠졌으면 퍼센트 없이 이름만
            const percent = reason.users?.[0]?.matchPercent
            return peopleParts(reason, percent != null ? `취향이 ${percent}% 맞는 ` : '')
        }
        case 'LIST_NEIGHBOR':
            return reason.list
                ? [{ listId: reason.list.id, title: reason.list.title }, ' 리스트에 함께 담긴 곡']
                : []
        default: {
            const text = reasonText(card, picked)
            return text ? [text] : []
        }
    }
}

// 먼저 보이는 한 사람과 나머지 인원. 한 명이면 그 사람의 별점
function peopleParts(reason, prefix) {
    const [first] = reason.users || []
    if (!first) return []
    const others = (reason.totalUserCount || 1) - 1
    const tail = others > 0 ? `님 외 ${others}명이 높게 평가한 곡` : `님이 ${formatRating(first.rating)}점을 남긴 곡`
    return [prefix, { userId: first.id, username: first.username }, tail].filter(Boolean)
}

function reasonText(card, picked) {
    const reason = card.reason || {}
    const name = genreLabel(reason.genreLabel)
    const genre = picked ? name : `선호 장르 ${name}`
    switch (card.source) {
        case 'SIMILAR_ARTIST':
            return reason.seedArtist ? `${withAndParticle(seedPhrase(reason))} 비슷한 아티스트` : ''
        case 'SIMILAR_OF_SIMILAR':
            return reason.seedArtist && reason.viaArtist
                ? `${withAndParticle(seedPhrase(reason))} 비슷한 ${reason.viaArtist.name}에서 이어진 아티스트`
                : ''
        case 'KNOWN_ARTIST':
            return reason.seedArtist ? `${seedPhrase(reason)}의 다른 곡` : ''
        case 'GENRE_TOP':
            return name ? `${genre} 인기곡` : ''
        case 'GENRE_CHART':
            return name ? `${genre} 차트 곡` : '차트에 있는 곡'
        case 'GENRE_CATALOG':
            if (!name) return ''
            return reason.seedArtist
                ? `${withAndParticle(seedPhrase(reason))} 같은 장르(${name})`
                : `${name} 장르 곡`
        // 하위 장르 이름은 서버가 준 그대로. genreLabel을 거치면 "하드 록"이 묶음 이름 "록"이 됨
        case 'SUBGENRE_ARTIST':
            return reason.seedArtist && reason.genreLabel
                ? `${withAndParticle(seedPhrase(reason))} 같은 하위 장르(${reason.genreLabel})`
                : ''
        case 'CHART':
            return '지금 차트에 있는 곡'
        case 'LABEL_MATE': {
            const { seedArtist, label } = reason
            if (!seedArtist || !label?.name) return ''
            const kind = label.kind === 'DISTRIBUTOR' ? '유통사' : '레이블'
            return `${withAndParticle(seedPhrase(reason))} 같은 ${kind}(${label.name})`
        }
        case 'FAN_RATING': {
            if (!reason.seedArtist) return ''
            const fans = reason.totalUserCount || 0
            const who = fans > 1 ? `${fans}명이` : '다른 회원이'
            return `${withObjectParticle(reason.seedArtist.name)} 좋아한 ${who} 높게 평가한 곡`
        }
        default:
            return ''
    }
}
