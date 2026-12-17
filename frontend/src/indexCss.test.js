import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import tailwindConfig from '../tailwind.config.js'
import { ROW_LINE } from './components/ui/rowClass'
import { FALLBACK_DARK_HEX, contrastRatio, mutedCoverRgb, parseHex, toneVars } from './utils/coverTone'

// 테스트 설정(css: false)이 CSS 가져오기를 비우므로 원문을 직접 읽음
const INDEX_CSS = readFileSync(resolve(import.meta.dirname, 'index.css'), 'utf8')

const block = (pattern) => {
    const match = INDEX_CSS.match(pattern)
    expect(match).not.toBeNull()
    return match[1]
}

describe('index.css 스크롤 여백', () => {
    it('전역 스크롤 여백은 머리글·하단 막대에 화면 고정 막대 높이 변수를 더함', () => {
        const rule = block(/\nhtml \{([^}]*)\}/)
        expect(rule).toMatch(/scroll-padding-top: calc\(4rem \+ 8px \+ var\(--mb-inset-top\)\);/)
        expect(rule).toMatch(/scroll-padding-bottom: calc\(var\(--mb-bottom-h\) \+ 8px \+ var\(--mb-inset-bottom\)\);/)
    })

    it.each([
        ['write-bar', '--mb-inset-top', '57px'],
        ['write-tools', '--mb-inset-bottom', '61px'],
        ['list-bar', '--mb-inset-top', '61px'],
        ['onboarding-bar', '--mb-inset-bottom', 'calc(65px + var(--mb-onboarding-pb))'],
    ])('data-scroll-inset="%s"가 있으면 %s를 %s로', (name, variable, value) => {
        const escaped = value.replace(/[()+]/g, '\\$&')
        expect(INDEX_CSS).toMatch(new RegExp(`html:has\\(\\[data-scroll-inset='${name}'\\]\\) \\{ ${variable}: ${escaped}; \\}`))
    })

    it('리스트 편집 저장 막대는 1024px 미만에서만 여백을 더함', () => {
        const rule = block(/@media \(max-width: 1023\.98px\) \{([^}]*\})\s*\}/)
        expect(rule).toContain("[data-scroll-inset='list-bar']")
    })
})

describe('index.css 떠 있는 하단 바', () => {
    it('본문·토스트 여백은 탭 알약(64px + 아래 간격)과 그 위 미리듣기 알약(간격 8px + 58px)이 차지하는 높이', () => {
        expect(block(/\nhtml\[data-bottom-nav\] \{([^}]*)\}/)).toContain('--mb-bottom-nav-h: calc(64px + var(--mb-dock-gap));')
        expect(block(/\nhtml\[data-player\]\[data-bottom-nav\] \{([^}]*)\}/)).toContain('--mb-player-h: 66px;')
        expect(INDEX_CSS).toContain('--mb-dock-gap: max(12px, calc(env(safe-area-inset-bottom) - 8px));')
    })

    it('탭이 없는 화면의 미리듣기 막대는 화면 아래에 붙은 57px 그대로', () => {
        expect(block(/\nhtml\[data-player\] \{([^}]*)\}/)).toContain('--mb-player-h: calc(57px + env(safe-area-inset-bottom));')
        expect(INDEX_CSS).toMatch(/@media \(max-width: 1023\.98px\) \{\s*html\[data-bottom-nav\] \.mb-player \{/)
    })
})

describe('index.css 떠 있는 하단 바의 유리', () => {
    const GLASS = String.raw`html\[data-bottom-nav\] \.mb-dock-glass`
    const light = block(new RegExp(`\\n  ${GLASS} \\{([^}]*)\\}`))
    const dark = block(new RegExp(`\\n  ${GLASS}\\[data-tone='dark'\\] \\{([^}]*)\\}`))
    const value = (rule, name) => rule.match(new RegExp(`(?:^|\\s)${name}: ([^;]*);`))[1]

    const clamp = (rgb) => rgb.map((v) => Math.min(255, Math.max(0, v)))
    const over = (fg, alpha, bg) => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha))
    // blur 뒤 saturate → contrast → brightness 순서
    const filtered = (rule, rgb) => {
        const [s, c, b] = ['saturate', 'contrast', 'brightness'].map((name) => Number(value(rule, 'backdrop-filter').match(new RegExp(`${name}\\((\\d+)%\\)`))[1]) / 100)
        const luma = [0.213, 0.715, 0.072]
        const gray = rgb.reduce((sum, v, i) => sum + v * luma[i], 0)
        return clamp(clamp(clamp(rgb.map((v) => gray + (v - gray) * s)).map((v) => (v - 127.5) * c + 127.5)).map((v) => v * b))
    }
    const rgba = (text) => text.match(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/).slice(1).map(Number)
    const steps = [0, 64, 128, 192, 255]
    const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => [r, g, b])))

    it('밝은 유리는 어떤 커버가 지나가도 고른 탭·보조 글자·오류가 4.5:1 이상', () => {
        const [wr, wg, wb, wa] = rgba(value(light, 'background-color'))
        const [tr, tg, tb, ta] = rgba(value(light, '--mb-dock-thumb'))
        const [active, muted, danger] = ['--mb-dock-active', '--mb-text-2', '--mb-danger'].map((name) => parseHex(value(light, name)))
        for (const color of colors) {
            const glass = over([wr, wg, wb], wa, filtered(light, color))
            expect(contrastRatio(active, over([tr, tg, tb], ta, glass))).toBeGreaterThanOrEqual(4.5)
            expect(contrastRatio(muted, glass)).toBeGreaterThanOrEqual(4.5)
            expect(contrastRatio(danger, glass)).toBeGreaterThanOrEqual(4.5)
        }
    })

    it('어두운 유리는 흰 글자를 쓰는 머리 색 위에서 4.5:1 이상이고, 흰 본문에 반쯤 걸쳐도 탭 글자가 읽힘', () => {
        // color-mix(in srgb, color-mix(in srgb, var(--mb-dock-tint, …) 커버%, 바탕) 불투명도%, transparent)
        const mix = (text) => { const [, part, base, alpha] = text.match(/ (\d+)%, (#\w{6})\) (\d+)%, transparent\)/); return (tint) => [over(tint, part / 100, parseHex(base)), alpha / 100] }
        const glassOf = mix(value(dark, 'background-color'))
        const thumbOf = mix(value(dark, '--mb-dock-thumb'))
        const [active, muted, danger] = ['--mb-dock-active', '--mb-text-2', '--mb-danger'].map((name) => parseHex(value(dark, name)))
        const heads = colors.map(mutedCoverRgb).filter((rgb) => rgb && toneVars(rgb).tone === 'dark')
        expect(heads.length).toBeGreaterThan(20)
        for (const head of [...heads, parseHex(FALLBACK_DARK_HEX)]) {
            for (const under of [head, [255, 255, 255]]) {
                const glass = over(...glassOf(head), filtered(dark, under))
                expect(contrastRatio(active, over(...thumbOf(head), glass))).toBeGreaterThanOrEqual(4.5)
                expect(contrastRatio(muted, glass)).toBeGreaterThanOrEqual(4.5)
                if (under === head) expect(contrastRatio(danger, glass)).toBeGreaterThanOrEqual(4.5)
            }
        }
    })

    it('두 톤이 이어서 바뀌도록 바탕은 단색, 흐림 함수는 같은 순서. 안쪽 글자도 같은 속도', () => {
        const order = (rule) => value(rule, 'backdrop-filter').match(/[a-z]+(?=\()/g)
        expect(order(dark)).toEqual(order(light))
        expect(`${light}${dark}`).not.toContain('gradient')
        expect(INDEX_CSS).toMatch(/\.mb-dock-glass :is\([^\n]*\{\s*transition: color var\(--mb-dock-time\) [^;]*background-color var\(--mb-dock-time\)/)
        expect(INDEX_CSS).toMatch(/prefers-reduced-motion: reduce\) \{\s*html\[data-bottom-nav\] \.mb-dock-glass,[^}]*--mb-dock-time: 0ms;/)
    })

    it('투명도를 줄이거나 흐림을 못 쓰면 두 톤 모두 불투명', () => {
        const reduced = block(/\n@media \(max-width: 1023\.98px\) and \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/)
        const unsupported = block(/\n@supports not \([^\n]*\{\s*@media \(max-width: 1023\.98px\) \{([\s\S]*?)\n {2}\}/)
        expect(reduced).toMatch(/[^-]backdrop-filter: none;/)
        for (const css of [reduced, unsupported]) {
            expect(css).toContain('background-color: var(--mb-paper);')
            expect(css).toMatch(/\[data-tone='dark'\] \{ background-color: color-mix\(in srgb, var\(--mb-dock-tint, #18181b\) \d+%, #\w{6}\); \}/)
        }
    })

    it('유리는 하단 탭 위에 떠 있을 때만 쓰고, 테두리는 투명하게 남겨 높이 58px 유지', () => {
        const uses = INDEX_CSS.split('\n').filter((line) => line.includes('.mb-dock-glass'))
        expect(uses.filter((line) => !line.trim().startsWith('html[data-bottom-nav] '))).toEqual([])
        expect(block(/\n {2}html\[data-bottom-nav\] \.mb-player \{([^}]*)\}/)).toContain('border: 1px solid transparent;')
    })
})

describe('index.css 세로 500px 이하의 막대', () => {
    const media = (query) => block(new RegExp(`\\n@media ${query.replace(/[()]/g, '\\$&')} \\{([\\s\\S]*?)\\n\\}`))
    const bars = media('(max-height: 500px)')
    const dock = media('(max-height: 500px) and (max-width: 1023.98px)')
    const small = media('(max-height: 500px) and (max-width: 639.98px)')

    it('상단 막대는 고정을 풀고, 그 아래에 붙던 화면 막대는 맨 위로, 스크롤 여백에서도 막대 높이를 뺌', () => {
        expect(bars).toContain('.mb-topbar { position: relative; }')
        expect(bars).toMatch(/\[data-scroll-inset='write-bar'\],\s*\[data-scroll-inset='list-bar'\] \{ top: 0; \}/)
        expect(INDEX_CSS).toMatch(/@media \(max-height: 500px\) \{\s*html \{ scroll-padding-top: calc\(8px \+ var\(--mb-inset-top\)\); \}\s*\}/)
        // 메뉴·알림이 막대에서 떨어지지 않도록 열린 동안은 고정
        expect(dock).toContain(".mb-topbar:has([aria-expanded='true']:not(dialog *)) { position: sticky; }")
    })

    it('탭은 54px이고, 미리듣기 막대는 그 옆이라 본문·토스트 여백에 높이를 더하지 않음', () => {
        expect(dock).toContain('html[data-bottom-nav] { --mb-bottom-nav-h: calc(54px + var(--mb-dock-gap)); }')
        expect(dock).toContain('html[data-player][data-bottom-nav] { --mb-player-h: 0px; }')
        expect(dock).toContain('left: calc(var(--mb-dock-left) + var(--mb-dock-nav-w) + 8px);')
        expect(dock).toContain('bottom: var(--mb-dock-gap);')
    })

    it('좁으면 제목·다음 곡을 접고 커버 자리에서 오류를 알림. 재생과 닫기는 남김', () => {
        const hidden = small.match(/([^{}]*)\{ display: none; \}/)[1]
        expect(hidden).toContain('.mb-player-info')
        expect(hidden).toContain('.mb-player-next')
        expect(hidden).not.toMatch(/toggle|close/)
        expect(small).toContain('.mb-player-alert { display: flex; }')
    })
})

describe('index.css 들은 날 달력', () => {
    it('터치 기기는 날짜 단추가 44px, 좁은 화면은 7열이 화면 안에 들도록 폭만 줄임', () => {
        const rule = block(/@media \(pointer: coarse\) \{\s*\.mb-date-popover \.rdp-root \{([^}]*)\}/)
        expect(rule).toMatch(/--rdp-day_button-height: 44px;/)
        expect(rule).toMatch(/--rdp-day_button-width: min\(44px, calc\(\(100vw - 42px\) \/ 7\)\);/)
        expect(rule).toMatch(/--rdp-day-width: min\(44px, calc\(\(100vw - 42px\) \/ 7\)\);/)
    })
})

describe('index.css 아티스트 사진 머리 막', () => {
    const px = (rule, name) => Number(rule.match(new RegExp(`${name}: (\\d+)px`))[1])
    // [검정 불투명도, 끝에서의 거리] 목록에서 그 자리의 값
    const alphaAt = (stops, at) => {
        const next = stops.findIndex(([, stop]) => stop >= at)
        if (next <= 0) return stops.at(next)[0]
        const [[a, from], [b, to]] = [stops[next - 1], stops[next]]
        return a + ((b - a) * (at - from)) / (to - from)
    }

    it('휴대폰은 상단 막대·뒤로 줄(120px)까지 검정 0.56 이상이고 아래 끝은 이어지는 머리 색', () => {
        const base = block(/\n\.mb-banner-scrim \{([^}]*)\}/)
        expect(base).toMatch(/rgb\(0 0 0 \/ 0\.56\) 120px/)
        expect(base).toMatch(/var\(--mb-cover\) 100%/)
    })

    it('리뷰 상세의 낮은 사진 머리는 글이 어디에 놓여도 4.5:1이 되도록 전체가 검정 0.62 이상', () => {
        const compact = block(/\n\.mb-banner-scrim-compact \{([^}]*)\}/)
        const alphas = [...compact.matchAll(/rgb\(0 0 0 \/ ([\d.]+)\)/g)].map((match) => Number(match[1]))
        expect(alphas).toHaveLength(4)
        expect(Math.min(...alphas)).toBeGreaterThanOrEqual(0.62)
    })

    it('md부터는 위아래 막을 겹쳐, 낮은 태블릿 머리에서도 글 구간이 0.56 이상이고 값이 갑자기 바뀌는 경계가 없음', () => {
        const md = block(/@media \(min-width: 768px\), \(max-height: 500px\) \{\s*\.mb-banner-scrim \{([^}]*)\}/)
        const lg = block(/@media \(min-width: 1024px\) and \(min-height: 501px\) \{\s*\.mb-banner-scrim \{([^}]*)\}/)
        expect(md).toContain('rgb(0 0 0 / 0.655) 0, rgb(0 0 0 / 0.31) var(--scrim-text), transparent calc(var(--scrim-text) + var(--scrim-fade))')
        expect(md).toContain('rgb(0 0 0 / 0.68) 0, rgb(0 0 0 / 0.64) 64px, rgb(0 0 0 / 0.56) 120px, rgb(0 0 0 / 0.42) 195px')

        // 머리 높이와 이름이 시작하는 자리(상단 막대 포함)
        for (const [rule, height, textTop] of [[md, 486, 133], [lg, 537, 247]]) {
            const text = px(rule, '--scrim-text')
            const bottom = [[0.655, 0], [0.31, text], [0, text + px(rule, '--scrim-fade')]]
            const top = [[0.68, 0], [0.64, 64], [0.56, 120], [0.42, 195]]
            const alpha = Array.from({ length: height + 1 }, (_, y) => 1 - (1 - alphaAt(top, y)) * (1 - alphaAt(bottom, height - y)))
            expect(Math.min(...alpha.slice(0, 121))).toBeGreaterThanOrEqual(0.56)
            expect(Math.min(...alpha.slice(textTop))).toBeGreaterThanOrEqual(0.59)
            expect(Math.max(...alpha.slice(1).map((value, index) => Math.abs(value - alpha[index])))).toBeLessThan(0.006)
        }
    })
})

describe('index.css 상단 막대 색 전환', () => {
    const speed = /(color|background-color|border-color|fill|filter) (\S+ms) (var\([^)]*\))/g
    const bar = [...block(/\n\.mb-topbar \{([^}]*)\}/).matchAll(speed)].map(([, , ...rest]) => rest.join(' '))

    it('막대 안 글자·칸·로고도 바탕과 같은 속도와 곡선으로 바뀜', () => {
        const inside = [...block(/\n\.mb-topbar-row :is\([^\n]*\{([^}]*)\}/).matchAll(speed)]
        expect(inside.map(([, property]) => property)).toEqual(['color', 'background-color', 'border-color', 'fill', 'filter'])
        expect(new Set([...bar, ...inside.map(([, , ...rest]) => rest.join(' '))])).toEqual(new Set(['200ms var(--mb-ease-enter)']))
    })

    it('눌림 축소는 원래 속도를 지키고 색만 맞추며, 줄인 모션에서는 모두 즉시', () => {
        expect(block(/\n\.mb-topbar-row \.mb-tap:not\([^\n]*\{([^}]*)\}/)).toContain('transition-duration: var(--mb-dur-1), 200ms, 200ms, 200ms;')
        expect(INDEX_CSS).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.mb-topbar \{ transition: none; \}\s*\.mb-topbar-row [^}]*\{ transition-duration: 0ms; \}/)
    })
})

describe('마우스를 올린 모양', () => {
    // 터치 기기는 누른 요소에 hover를 남기므로 조건 없는 hover 규칙은 손을 뗀 뒤에도 보임
    const unguarded = (css) => {
        const found = []
        postcss.parse(css).walkRules(/:hover/, (rule) => {
            for (let node = rule.parent; node; node = node.parent) if (node.type === 'atrule' && /hover:\s*(hover|none)|prefers-reduced-motion/.test(node.params)) return
            found.push(rule.selector)
        })
        return found
    }

    // ROW_LINE에는 앞줄의 hover를 보는 변형이 있어 hover: 설정만으로는 걸러지지 않음
    it('Tailwind로 만든 hover 규칙은 마우스 기기에서만', async () => {
        const content = [{ raw: `hover:bg-mb-surface-2 group-hover:underline group-hover/play:hidden ${ROW_LINE}` }]
        const { css } = await postcss([tailwindcss({ ...tailwindConfig, content })]).process('@tailwind utilities;', { from: undefined })

        expect(css).toMatch(/hover\\:bg-mb-surface-2:hover/)
        expect(css).toMatch(/\.group:hover /)
        expect(css).toMatch(/li:hover\+/)
        expect(unguarded(css)).toEqual([])
    })

    // 일부 터치 기기는 hover가 된다고 알려, 숨기는 조건이 더 넓으면 숨은 채 다시 나타나지 않음
    it('올려야 보이는 단추는 마우스 기기에서만 숨김', () => {
        const shown = readdirSync(import.meta.dirname, { recursive: true })
            .filter((file) => /\.jsx$/.test(file) && !/\.test\.jsx$/.test(file))
            .flatMap((file) => readFileSync(resolve(import.meta.dirname, file), 'utf8').split('\n').filter((line) => line.includes('group-hover:opacity-100')))

        expect(shown.length).toBeGreaterThan(0)
        expect(shown.filter((line) => !line.includes('[@media(hover:hover)_and_(pointer:fine)]:opacity-0') || /[\s"'`]opacity-0/.test(line))).toEqual([])
    })

    // 남는 것은 손가락으로 끄는 탐색 막대 손잡이(터치에서는 늘 보임), 스크롤 막대, 마우스 조건 규칙을 되돌리는 휴대폰 규칙
    it.each([
        ['index.css', 'index.css', ['.mb-range:not(:disabled):hover::-webkit-slider-thumb', '.mb-range:not(:disabled):hover::-moz-range-thumb', '.group:hover .mb-fan .mb-fan-item', '::-webkit-scrollbar-thumb:hover']],
        ['landing.css', 'components/landing/landing.css', []],
    ])('%s에 직접 쓴 hover도 마우스 기기에서만', (_, file, allowed) => {
        const css = readFileSync(resolve(import.meta.dirname, file), 'utf8')
        expect(unguarded(css).map((selector) => selector.split(',')[0].trim())).toEqual(allowed)
    })
})
