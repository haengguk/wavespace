import { useEffect, useState } from 'react'
import { fromOklch, toHex, toOklch, toneSourceUrl } from '../../utils/coverTone'

// 히어로 커버 무대 뒤 광원 색. 화면 머리용 색(useCoverTone)은 무채색에 가까운 커버를 연회색으로 돌려 흰 바탕 위 광원이 보이지 않으므로 따로 계산
const SAMPLE = 32
// 이보다 옅거나 어두운 픽셀은 색으로 보지 않음
const MIN_PIXEL_CHROMA = 0.04
const MIN_PIXEL_LIGHTNESS = 0.12
// 색이 있는 픽셀이 이보다 적으면 무채색 커버
const MIN_COLOR_SHARE = 0.06
const HUE_STEP = 15
const HUE_BINS = 360 / HUE_STEP
// 흰 바탕에서 묻히지도 네온처럼 튀지도 않는 범위
const L_RANGE = [0.45, 0.6]
const C_RANGE = [0.075, 0.12]

const clamp = (value, [min, max]) => Math.min(Math.max(value, min), max)
const radians = (degrees) => (degrees * Math.PI) / 180

export const NEUTRAL_GLOW = toHex(fromOklch({ L: 0.55, C: 0.008, h: 285 }))

// RGBA 픽셀 → 광원 색. 채도를 합친 무게가 가장 큰 색조를 커버의 색으로 봄. 칸 경계에 걸친 색이 갈리지 않도록 이웃 칸에도 함께 더함
export function glowColor(data) {
    const bins = Array.from({ length: HUE_BINS }, () => ({ count: 0, weight: 0, light: 0, x: 0, y: 0 }))
    for (let i = 0; i < data.length; i += 4) {
        const { L, C, h } = toOklch([data[i], data[i + 1], data[i + 2]])
        if (data[i + 3] < 128 || C < MIN_PIXEL_CHROMA || L < MIN_PIXEL_LIGHTNESS) continue
        const index = Math.floor(h / HUE_STEP)
        for (const near of [index - 1, index, index + 1]) {
            const bin = bins[(near + HUE_BINS) % HUE_BINS]
            bin.count += 1
            bin.weight += C
            bin.light += L * C
            bin.x += Math.cos(radians(h)) * C
            bin.y += Math.sin(radians(h)) * C
        }
    }
    const main = bins.reduce((best, bin) => (bin.weight > best.weight ? bin : best))
    if (main.count < (data.length / 4) * MIN_COLOR_SHARE) return NEUTRAL_GLOW
    return toHex(fromOklch({
        L: clamp(main.light / main.weight, L_RANGE),
        C: clamp(main.weight / main.count, C_RANGE),
        h: ((Math.atan2(main.y, main.x) * 180) / Math.PI + 360) % 360,
    }))
}

const colors = new Map()

// 보이는 커버와 별개로 작은 그림을 익명 요청으로 받아 읽음. 읽을 수 없는 주소나 실패는 중립 회색
async function loadGlowColor(url) {
    const src = toneSourceUrl(url)
    if (!src) return NEUTRAL_GLOW
    if (colors.has(src)) return colors.get(src)
    try {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.src = src
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = SAMPLE
        canvas.height = SAMPLE
        const context = canvas.getContext('2d', { willReadFrequently: true })
        context.drawImage(image, 0, 0, SAMPLE, SAMPLE)
        const color = glowColor(context.getImageData(0, 0, SAMPLE, SAMPLE).data)
        colors.set(src, color)
        return color
    } catch {
        return NEUTRAL_GLOW
    }
}

// 커버 주소 → 광원 색. 처음 고른 커버의 색을 알기 전에는 null, 다른 커버로 바꾸는 동안에는 이전 색 유지
export default function useGlowColor(url) {
    const [color, setColor] = useState(null)

    useEffect(() => {
        if (!url) return undefined
        let active = true
        loadGlowColor(url).then((next) => { if (active) setColor(next) })
        return () => { active = false }
    }, [url])

    return color
}
