import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import SiteFooter from './SiteFooter'

// 테스트 설정(css: false)이 CSS 가져오기(?raw 포함)를 비우므로 원문을 직접 읽음
const INDEX_CSS = readFileSync(resolve(import.meta.dirname, '../../index.css'), 'utf8')

describe('SiteFooter', () => {
    it('두 글자 바로가기도 눌림 폭 44px', () => {
        renderWithProviders(<SiteFooter />)

        const nav = screen.getByRole('navigation', { name: '바로가기' })
        for (const name of ['음악', '공연', '회원']) {
            expect(within(nav).getByRole('link', { name })).toHaveClass('h-11', 'min-w-11', 'justify-center')
        }
    })

    it('단축키 표시(.mb-kbd)는 메타 하한 14px', () => {
        const rule = INDEX_CSS.match(/\.mb-kbd\s*\{([^}]*)\}/)
        expect(rule).not.toBeNull()
        expect(rule[1]).toMatch(/font-size:\s*0\.875rem;/)
    })
})
