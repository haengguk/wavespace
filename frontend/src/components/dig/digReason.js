import { withAndParticle, withObjectParticle } from '../../utils/korean'
import { formatRating } from '../../utils/rating'

// 시드 아티스트를 알게 된 경로. 평가는 실제 별점을 붙임
const seedPhrase = (reason) => {
    const name = reason.seedArtist?.name
    switch (reason.seedKind) {
        case 'RATING':
            return reason.rating != null ? `${formatRating(reason.rating)}점을 준 ${name}` : `높게 평가한 ${name}`
        case 'PICK':
            return `대표 픽으로 고른 ${name}`
        case 'LISTEN_LATER':
            return `나중에 듣기에 담은 ${name}`
        case 'DIG_SAVE':
            return `디깅에서 담은 ${name}`
        default:
            return name
    }
}

// 카드의 추천 근거 한 줄. 서버가 준 실제 근거로만 조립하고, 재료가 없으면 지어내지 않고 빈 값.
// 주간 디깅은 고를 당시의 근거가 그 사이 비면(탈퇴·비공개 리스트 등) 빈 값 대신 묶음에 고른 곡이라고만 씀.
// 직접 고르기의 장르는 사용자가 고른 장르라 "선호 장르"를 붙이지 않음
export function digReasonText(card, { picked = false, weekly = false } = {}) {
    const text = reasonText(card, picked)
    return text || (weekly ? '이번 주 디깅에 고른 곡' : '')
}

function reasonText(card, picked) {
    const reason = card.reason || {}
    const genre = picked ? reason.genreLabel : `선호 장르 ${reason.genreLabel}`
    switch (card.source) {
        case 'SIMILAR_ARTIST':
            return reason.seedArtist ? `${withAndParticle(seedPhrase(reason))} 비슷한 아티스트` : ''
        case 'KNOWN_ARTIST':
            return reason.seedArtist ? `${seedPhrase(reason)}의 다른 곡` : ''
        case 'FRIEND_RATING': {
            const [first] = reason.users || []
            if (!first) return ''
            const others = (reason.totalUserCount || 1) - 1
            return others > 0
                ? `${first.username}님 외 ${others}명이 높게 평가한 곡`
                : `${first.username}님이 ${formatRating(first.rating)}점을 남긴 곡`
        }
        case 'LIST_NEIGHBOR':
            return reason.list ? `${reason.list.title} 리스트에 함께 담긴 곡` : ''
        case 'GENRE_TOP':
            return reason.genreLabel ? `${genre} 인기곡` : ''
        case 'GENRE_CHART':
            return reason.genreLabel ? `${genre} 차트 곡` : '차트에 있는 곡'
        case 'GENRE_CATALOG':
            if (!reason.genreLabel) return ''
            return reason.seedArtist
                ? `${withAndParticle(reason.seedArtist.name)} 같은 장르(${reason.genreLabel})`
                : `${reason.genreLabel} 장르 곡`
        case 'CHART':
            return '지금 차트에 있는 곡'
        case 'LABEL_MATE': {
            const { seedArtist, label } = reason
            if (!seedArtist || !label?.name) return ''
            const kind = label.kind === 'DISTRIBUTOR' ? '유통사' : '레이블'
            return `${withAndParticle(seedArtist.name)} 같은 ${kind}(${label.name})`
        }
        case 'FAN_RATING': {
            if (!reason.seedArtist) return ''
            const fans = reason.totalUserCount || 0
            const who = fans > 1 ? `${fans}명이` : '다른 리스너가'
            return `${withObjectParticle(reason.seedArtist.name)} 좋아한 ${who} 높게 평가한 곡`
        }
        default:
            return ''
    }
}
