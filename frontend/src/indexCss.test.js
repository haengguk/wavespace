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

describe('index.css 들은 날 달력', () => {
    it('터치 기기는 날짜 단추가 44px, 좁은 화면은 7열이 화면 안에 들도록 폭만 줄임', () => {
        const rule = block(/@media \(pointer: coarse\) \{\s*\.mb-date-popover \.rdp-root \{([^}]*)\}/)
        expect(rule).toMatch(/--rdp-day_button-height: 44px;/)
        expect(rule).toMatch(/--rdp-day_button-width: min\(44px, calc\(\(100vw - 42px\) \/ 7\)\);/)
        expect(rule).toMatch(/--rdp-day-width: min\(44px, calc\(\(100vw - 42px\) \/ 7\)\);/)
    })
})

describe('index.css 아티스트 사진 머리 막', () => {
    it('상단 막대·뒤로 줄(120px)과 이름 ~ 버튼 줄(290px) 높이까지 흰 글자 4.5:1이 되는 검정 0.56 이상', () => {
        const base = block(/\n\.mb-banner-scrim \{([^}]*)\}/)
        expect(base).toMatch(/rgb\(0 0 0 \/ 0\.56\) 120px/)
        // 사진 아래 끝은 이어지는 머리 색과 같은 색
        expect(base).toMatch(/var\(--mb-cover\) 100%/)
        const md = block(/@media \(min-width: 768px\) \{\s*\.mb-banner-scrim \{([^}]*)\}/)
        expect(md).toMatch(/rgb\(0 0 0 \/ 0\.56\) 120px/)
        expect(md).toMatch(/rgb\(0 0 0 \/ 0\.6\) calc\(100% - 290px\)/)
    })
})
