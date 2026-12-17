import { loadCoverTone } from '../../hooks/useCoverTone'
import { FALLBACK_DARK, FALLBACK_LIGHT, fromOklch, parseHex, toneVars, toOklch } from '../../utils/coverTone'

// 스테이지 색의 최소 밝기와, 밝게 올릴 때 탁해지지 않는 최소 채도. 커버 머리와 달리 화면의 40%를 덮어 같은 색도 더 어둡게 보임
const MIN_LIGHTNESS = 0.45
const MIN_LIFTED_CHROMA = 0.07

// 무채색 커버 판정은 객체가 아니라 색 값으로. 새로고침 뒤 저장소에서 읽은 색은 FALLBACK_LIGHT와 다른 객체
export const isColored = (tone) => tone.cover !== FALLBACK_LIGHT.cover && tone.cover !== FALLBACK_DARK.cover

const chromaOf = (tone) => toOklch(parseHex(tone.cover)).C

// 너무 어두운 커버 색은 색조를 지킨 채 최소 밝기까지 올림
export function liftTone(tone) {
    const { L, C, h } = toOklch(parseHex(tone.cover))
    if (L >= MIN_LIGHTNESS) return tone
    return toneVars(fromOklch({ L: MIN_LIGHTNESS, C: Math.max(C, MIN_LIFTED_CHROMA), h }))
}

// 커버 하나로 정하는 넓은 색 면의 색. 무채색은 폴백 색 그대로(밝기를 올리면 없던 색조가 생김)
export const stageToneOf = (tone) => (isColored(tone) ? liftTone(tone) : tone)

// 앞에서부터 색이 있는 첫 커버. 검정·흰색 커버는 화면이 어두워지거나 흰 본문에 묻혀 스테이지 색으로 쓰지 않음
export async function firstColoredCover(urls) {
    for (const url of urls) {
        const tone = await loadCoverTone(url)
        if (isColored(tone)) return { url, tone: liftTone(tone) }
    }
    return null
}

// 색이 가장 선명한 커버. 아직 고른 것이 없는 첫 화면의 색이고, 선명함이 같으면 앞의 곡
export async function mostVividCover(urls) {
    const tones = await Promise.all(urls.map(loadCoverTone))
    let best = null
    tones.forEach((tone, index) => {
        if (isColored(tone) && (!best || chromaOf(tone) > chromaOf(best.tone))) best = { url: urls[index], tone }
    })
    return best && { url: best.url, tone: liftTone(best.tone) }
}

const FAN_SIZE = 5

// 부채꼴에 놓을 커버. 앞 묶음부터 한 장씩 돌아가며 뽑고 모자라면 fillers로 채움. 같은 커버는 한 번만, 첫 장이 가운데
export function fanCovers(groups, fillers = []) {
    const picked = new Set()
    const take = (url) => { if (url && picked.size < FAN_SIZE) picked.add(url) }
    const rounds = Math.max(0, ...groups.map((group) => group.length))
    for (let round = 0; round < rounds; round += 1) groups.forEach((group) => take(group[round]))
    fillers.forEach(take)
    return [...picked]
}
