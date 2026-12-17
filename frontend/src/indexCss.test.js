import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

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
