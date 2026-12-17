// 커버 대표색 → 색 머리 변수. 수치 근거는 DESIGN.md의 The Muted Cover Rule·The Contrast Flip Rule

export const INK = '#111111'
export const WHITE = '#ffffff'
export const FALLBACK_LIGHT_HEX = '#f3f4f6'
export const FALLBACK_DARK_HEX = '#18181b'

// 이 채도 아래는 무채색 커버로 보고 색을 입히지 않음
const ACHROMATIC_CHROMA = 0.035
const LIGHT_FALLBACK_FROM = 0.6
const L_SHIFT = 0.08
const L_MIN = 0.3
const L_MAX = 0.7
const C_SCALE = 0.75
const C_MAX = 0.12
const MIN_CONTRAST = 4.5
// 유채색 픽셀이 이보다 적으면 작은 색 조각보다 넓은 무채색 면을 따름
const MIN_CHROMATIC_SHARE = 0.35

const toLinear = (c) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

const toSrgb = (c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, v)) * 255)
}

export const parseHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

export const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

export function toOklch([r, g, b]) {
    const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)]
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    return { L, C: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 }
}

export function fromOklch({ L, C, h }) {
    const a = C * Math.cos((h * Math.PI) / 180)
    const b = C * Math.sin((h * Math.PI) / 180)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    return [
        toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ]
}

const luminance = ([r, g, b]) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)

export function contrastRatio(x, y) {
    const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p)
    return (hi + 0.05) / (lo + 0.05)
}

const blend = (fg, bg, alpha) => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha))

// 보조 글자 불투명도는 기본값에서 시작해 면 위 4.5:1이 될 때까지 올림
function secondaryAlpha(fg, bg, start) {
    for (let alpha = start; alpha < 1; alpha += 0.02) {
        if (contrastRatio(blend(fg, bg, alpha), bg) >= MIN_CONTRAST) return Number(alpha.toFixed(2))
    }
    return 1
}

// 머리 위 반투명 채움(hover·검색칸·현재 메뉴). 기본 방향으로 채웠을 때 글자가 4.5:1에 못 미치면 반대 방향으로 채움.
// 그 채움 위에 놓이는 보조 글자(--mb-on-cover-2-fill)는 채운 면 기준으로 불투명도를 한 번 더 올림.
// strong은 채운 단추에 올렸을 때의 한 단계 진한 값으로, 글자가 4.5:1을 지키는 데까지만
function hoverFill(fg, coverRgb, overlays) {
    const readable = (rgb, alpha) => contrastRatio(fg, blend(rgb, coverRgb, alpha)) >= MIN_CONTRAST
    const [rgb, alpha, strongAlpha] = overlays.find(([over, value]) => readable(over, value)) ?? overlays[overlays.length - 1]
    let strong = strongAlpha
    while (strong > alpha && !readable(rgb, strong)) strong = Number((strong - 0.01).toFixed(2))
    const css = (value) => `rgba(${rgb.map(Math.round).join(', ')}, ${value})`
    return { surfaces: [alpha, strong].map((value) => blend(rgb, coverRgb, value)), css: css(alpha), strong: css(strong) }
}

export function toneVars(coverRgb) {
    const ink = parseHex(INK)
    const white = parseHex(WHITE)
    const light = contrastRatio(coverRgb, ink) >= contrastRatio(coverRgb, white)
    const cover = toHex(coverRgb)
    const { L, C, h } = toOklch(coverRgb)
    // 머리 위 커버 그림자는 머리 색을 어둡게 한 같은 색조
    const shade = toHex(fromOklch({ L: Math.max(0.12, L * 0.4), C: C * 0.8, h }))
    if (light) {
        const alpha = secondaryAlpha(ink, coverRgb, 0.72)
        const fill = hoverFill(ink, coverRgb, [[ink, 0.08, 0.14], [white, 0.3, 0.42]])
        const fillAlpha = fill.surfaces.reduce((start, surface) => secondaryAlpha(ink, surface, start), alpha)
        return {
            tone: 'light',
            cover,
            vars: {
                '--mb-cover': cover,
                '--mb-cover-shade': shade,
                '--mb-on-cover': INK,
                '--mb-on-cover-2': `rgba(17, 17, 17, ${alpha})`,
                '--mb-on-cover-2-fill': `rgba(17, 17, 17, ${fillAlpha})`,
                '--mb-on-cover-hover': fill.css,
                '--mb-on-cover-strong': fill.strong,
                '--mb-on-cover-line': 'rgba(17, 17, 17, 0.3)',
                '--mb-head-btn': INK,
                '--mb-head-btn-ink': WHITE,
            },
        }
    }
    const alpha = secondaryAlpha(white, coverRgb, 0.78)
    const fill = hoverFill(white, coverRgb, [[white, 0.12, 0.18], [[0, 0, 0], 0.16, 0.24]])
    const fillAlpha = fill.surfaces.reduce((start, surface) => secondaryAlpha(white, surface, start), alpha)
    return {
        tone: 'dark',
        cover,
        vars: {
            '--mb-cover': cover,
            '--mb-cover-shade': shade,
            '--mb-on-cover': WHITE,
            '--mb-on-cover-2': `rgba(255, 255, 255, ${alpha})`,
            '--mb-on-cover-2-fill': `rgba(255, 255, 255, ${fillAlpha})`,
            '--mb-on-cover-hover': fill.css,
            '--mb-on-cover-strong': fill.strong,
            '--mb-on-cover-line': 'rgba(255, 255, 255, 0.4)',
            '--mb-head-btn': WHITE,
            '--mb-head-btn-ink': INK,
        },
    }
}

export const FALLBACK_LIGHT = toneVars(parseHex(FALLBACK_LIGHT_HEX))
export const FALLBACK_DARK = toneVars(parseHex(FALLBACK_DARK_HEX))

// 사진을 까는 머리(아티스트 배경). 사진마다 밝기가 달라 어두운 막 위 흰 글자로 고정하고,
// 막이 완전히 어둡지는 않으므로 보조 글자는 단색 어두운 머리보다 밝게
export const PHOTO_TONE = {
    ...FALLBACK_DARK,
    vars: {
        ...FALLBACK_DARK.vars,
        '--mb-on-cover-2': 'rgba(255, 255, 255, 0.9)',
        '--mb-on-cover-2-fill': 'rgba(255, 255, 255, 0.92)',
        '--mb-on-cover-line': 'rgba(255, 255, 255, 0.5)',
    },
}

// 원색은 밝기·채도를 눌러 차분하게. 검정·흰 글자 모두 4.5:1에 못 미치는 중간 밝기는 흰 글자가 될 때까지 어둡게
export function mutedCoverRgb(rgb) {
    const { L, C, h } = toOklch(rgb)
    if (C < ACHROMATIC_CHROMA) return null
    const ink = parseHex(INK)
    const white = parseHex(WHITE)
    let next = { L: Math.min(L_MAX, Math.max(L_MIN, L - L_SHIFT)), C: Math.min(C * C_SCALE, C_MAX), h }
    let out = fromOklch(next)
    for (let step = 0; step < 20; step += 1) {
        if (Math.max(contrastRatio(out, ink), contrastRatio(out, white)) >= MIN_CONTRAST) break
        next = { ...next, L: next.L - 0.02 }
        out = fromOklch(next)
    }
    return out
}

// 대표색 하나 → 머리 변수. 없거나 무채색이면 연회색·딥 차콜
export function coverTone(rgb) {
    if (!rgb) return FALLBACK_LIGHT
    const muted = mutedCoverRgb(rgb)
    if (muted) return toneVars(muted)
    return toOklch(rgb).L >= LIGHT_FALLBACK_FROM ? FALLBACK_LIGHT : FALLBACK_DARK
}

// RGBA 픽셀 → 대표색. 넓게 깔린 색을 기본으로 하되 채도가 높은 쪽에 약간 가산
export function representativeColor(data) {
    const bins = new Map()
    let chromatic = 0
    let achromatic = 0
    let achromaticL = 0
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue
        const rgb = [data[i], data[i + 1], data[i + 2]]
        const { L, C } = toOklch(rgb)
        if (C < ACHROMATIC_CHROMA) {
            achromatic += 1
            achromaticL += L
            continue
        }
        chromatic += 1
        const key = ((rgb[0] >> 5) << 6) | ((rgb[1] >> 5) << 3) | (rgb[2] >> 5)
        const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
        bin.n += 1
        bin.r += rgb[0]
        bin.g += rgb[1]
        bin.b += rgb[2]
        bins.set(key, bin)
    }
    const total = chromatic + achromatic
    if (total === 0) return null
    if (chromatic / total < MIN_CHROMATIC_SHARE) {
        const L = achromaticL / achromatic
        return L >= LIGHT_FALLBACK_FROM ? parseHex(FALLBACK_LIGHT_HEX) : parseHex(FALLBACK_DARK_HEX)
    }
    let best = null
    let bestScore = -1
    for (const bin of bins.values()) {
        const rgb = [bin.r / bin.n, bin.g / bin.n, bin.b / bin.n].map(Math.round)
        const score = bin.n * (1 + Math.min(toOklch(rgb).C, 0.2))
        if (score > bestScore) {
            best = rgb
            bestScore = score
        }
    }
    return best
}

export const toneFromPixels = (data) => coverTone(representativeColor(data))

// 다른 출처 읽기를 허용하는 호스트만. 그 밖(R2·KOPIS)은 캔버스가 오염되어 추출 불가
const READABLE_HOSTS = [/\.mzstatic\.com$/, /^upload\.wikimedia\.org$/, /^assets\.fanart\.tv$/]

export function toneSourceUrl(url) {
    if (!url) return null
    let parsed
    try {
        parsed = new URL(url)
    } catch {
        return null
    }
    if (parsed.protocol !== 'https:' || !READABLE_HOSTS.some((host) => host.test(parsed.hostname))) return null
    if (parsed.hostname.endsWith('.mzstatic.com')) {
        parsed.pathname = parsed.pathname.replace(/\/\d+x\d+[a-z-]*\.(jpg|jpeg|png|webp)$/i, '/64x64bb.jpg')
    }
    // Fanart.tv 원본은 1000px 이상이라 2초 안에 못 받는 일이 잦음. 같은 그림의 작은 미리보기 경로로
    if (parsed.hostname === 'assets.fanart.tv') {
        parsed.pathname = parsed.pathname.replace(/^\/fanart\//, '/preview/')
    }
    return parsed.toString()
}
