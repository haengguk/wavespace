import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { OPEN_SHORTCUTS_EVENT } from '../../utils/shortcuts'
import SiteFooter from './SiteFooter'

// 테스트 설정(css: false)이 CSS 가져오기(?raw 포함)를 비우므로 원문을 직접 읽음
const source = (path) => readFileSync(resolve(import.meta.dirname, path), 'utf8')
const INDEX_CSS = source('../../index.css')

describe('SiteFooter', () => {
    afterEach(() => vi.restoreAllMocks())

    it('머리·하단 탭과 겹치는 바로가기 없이 저작권·출처·권리 신고 고지와 약관 링크만 작은 글자로 둠', () => {
        renderWithProviders(<SiteFooter />)
        const footer = screen.getByRole('contentinfo')

        expect(footer.firstElementChild).toHaveClass('text-[11px]', 'md:text-xs')
        expect(footer).toHaveTextContent('© 2026 Wavespace')
        expect(footer).toHaveTextContent('곡 정보·앨범 이미지·미리듣기는 Apple에서 제공합니다.')
        expect(footer).toHaveTextContent('출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)')
        expect(screen.getByText('(재)예술경영지원센터')).toHaveClass('whitespace-nowrap')
        expect(footer).toHaveTextContent('세트리스트는 setlist.fm에서 제공합니다.')
        expect(footer).toHaveTextContent('권리 침해 신고:')
        expect(screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]))
            .toEqual([['개인정보처리방침', '/privacy'], ['이용약관', '/terms']])
    })

    it('약관 링크와 단축키는 글자가 작아도 눌림 영역을 위아래로 넓히고, 단축키는 안내 창을 엶', async () => {
        const opened = vi.fn()
        window.addEventListener(OPEN_SHORTCUTS_EVENT, opened)
        const { events } = renderWithProviders(<SiteFooter />)

        const shortcuts = screen.getByRole('button', { name: '단축키' })
        for (const control of [...screen.getAllByRole('link'), shortcuts]) {
            expect(control).toHaveClass('relative', 'before:-inset-y-2.5')
        }
        await events.click(shortcuts)
        expect(opened).toHaveBeenCalledTimes(1)
        window.removeEventListener(OPEN_SHORTCUTS_EVENT, opened)
    })

    // 푸터는 모든 화면의 첫 JS에 들어감
    it('운영자 정보(전화번호 포함)를 통째로 불러오지 않고 공개 연락처만 씀', () => {
        expect(source('./SiteFooter.jsx')).not.toContain('legal/operator')
        expect(source('../../legal/contact.js')).not.toMatch(/\d{2,3}-\d{3,4}-\d{4}/)
        expect(source('../../legal/contact.js')).not.toContain("from './operator'")
    })

    it('온보딩 화면에서는 그리지 않음', () => {
        renderWithProviders(<SiteFooter />, { route: '/welcome/3' })
        expect(screen.queryByRole('contentinfo')).toBeNull()
    })

    it('단축키 표시(.mb-kbd)는 메타 하한 14px', () => {
        const rule = INDEX_CSS.match(/\.mb-kbd\s*\{([^}]*)\}/)
        expect(rule).not.toBeNull()
        expect(rule[1]).toMatch(/font-size:\s*0\.875rem;/)
    })
})
