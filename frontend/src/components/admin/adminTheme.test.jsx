import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/react'
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'
import { Button, SearchInput, SegmentedControl, Skeleton } from '../ui'

// 테스트 설정(css: false)이 CSS 가져오기를 비우므로 원문을 직접 읽음
const CSS = postcss.parse(readFileSync(resolve(import.meta.dirname, 'admin.css'), 'utf8'))

const rules = []
CSS.walkRules((rule) => rules.push(rule))
const selectors = rules.flatMap((rule) => rule.selectors)
const valuesOf = (selector) => {
    const rule = rules.find((item) => item.selector === selector)
    return Object.fromEntries(rule.nodes.filter((node) => node.type === 'decl').map((node) => [node.prop, node.value]))
}

const channel = (value) => {
    const ratio = value / 255
    return ratio <= 0.04045 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4
}
const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((at) => channel(Number.parseInt(hex.slice(at, at + 2), 16)))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (light + 0.05) / (dark + 0.05)
}

describe('admin.css 범위', () => {
    it('관리 화면을 떠난 뒤에도 남는 CSS라 모든 규칙이 .mb-admin-theme 안에만 걸림', () => {
        expect(selectors.length).toBeGreaterThan(0)
        expect(selectors.filter((selector) => !/^\.mb-admin-theme(?= |$)/.test(selector))).toEqual([])
    })

    it('hover 규칙은 모두 마우스 기기 조건 안', () => {
        const loose = rules.filter((rule) => rule.selector.includes(':hover') && rule.parent.params !== '(hover: hover)')
        expect(loose.map((rule) => rule.selector)).toEqual([])
    })
})

describe('admin.css가 덮어쓰는 공용 컨트롤', () => {
    const Controls = () => (
        <div className="mb-admin-theme">
            <Button variant="secondary">더 보기</Button>
            <Button variant="danger">숨기기</Button>
            <SearchInput />
            <SegmentedControl label="기간" items={[{ key: '7', label: '7일' }]} value="7" onChange={() => {}} />
            <Skeleton />
            <div className="mb-tile"><SegmentedControl label="카드 안 기간" items={[{ key: '7', label: '7일' }]} value="7" onChange={() => {}} /></div>
        </div>
    )

    it.each(['.mb-tap', "[role='radiogroup']", "form[role='search']", '.react-loading-skeleton'])('%s 선택자가 실제 컴포넌트에 닿음', (hook) => {
        const { container } = render(<Controls />)
        const targets = selectors.filter((selector) => selector.includes(hook) && !/\.mb-admin-(nest|kpis)/.test(selector))
        expect(targets.length).toBeGreaterThan(0)
        const missed = targets.filter((selector) => !container.querySelector(selector.replace(':hover:not(:disabled)', '')))
        expect(missed).toEqual([])
    })

    it('보조 단추 규칙은 주 단추·글자 단추에 걸리지 않음', () => {
        const { container } = render(
            <div className="mb-admin-theme">
                <Button>지정</Button>
                <Button disabled>지정</Button>
                <Button variant="ghost">다시 시도</Button>
            </div>,
        )
        expect(container.querySelectorAll('.mb-admin-theme .mb-tap.rounded-full.bg-mb-surface-2')).toHaveLength(0)
    })
})

describe('admin.css 대비', () => {
    const theme = valuesOf('.mb-admin-theme')

    it.each([0, 1, 2, 3, 4])('농도 %i단계의 숫자는 4.5:1 이상', (step) => {
        expect(contrast(theme[`--mb-heat-${step}`], theme[`--mb-heat-${step}-ink`])).toBeGreaterThanOrEqual(4.5)
    })

    it('보조 글자와 링크는 바탕·카드·행 hover·중첩 박스·펼친 지표 위에서 4.5:1 이상', () => {
        const surfaces = [
            theme['--mb-bg'],
            theme['--mb-fill'],
            theme['--mb-fill-strong'],
            theme['--mb-surface-2'],
            valuesOf('.mb-admin-theme .mb-admin-nest')['background-color'],
            valuesOf('.mb-admin-theme .mb-admin-panel')['--mb-fill'],
            valuesOf('.mb-admin-theme .mb-admin-kpis > [data-selected]')['--mb-fill'],
        ]
        for (const surface of surfaces) {
            expect(contrast(theme['--mb-text-2'], surface)).toBeGreaterThanOrEqual(4.5)
            expect(contrast(theme['--mb-accent-text'], surface)).toBeGreaterThanOrEqual(4.5)
        }
    })

    it('상태 배지·정지 안내의 글자는 자기 바탕 위에서 4.5:1 이상', () => {
        const faces = rules.filter((rule) => /\.mb-admin-(chip(\[|$)|alert|count)/.test(rule.selector))
        expect(faces).toHaveLength(7)
        for (const { selector } of faces) {
            const values = valuesOf(selector)
            const face = values['background-color'].replace('var(--mb-adm-danger-solid)', theme['--mb-adm-danger-solid'])
            expect(contrast(values.color, face)).toBeGreaterThanOrEqual(4.5)
        }
    })
})
