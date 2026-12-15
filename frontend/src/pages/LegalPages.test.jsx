import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../test/render'
import { OPERATOR, PLACEHOLDER } from '../legal/operator'
import PrivacyPage from './PrivacyPage'
import TermsPage from './TermsPage'

describe('법적 문서 운영자 정보', () => {
    it('운영자 정보에 빈 칸이 없음', () => {
        const blanks = Object.entries(OPERATOR).filter(([, value]) => !value).map(([key]) => key)
        expect(blanks).toEqual([])
    })

    it.each([
        ['개인정보처리방침', () => <PrivacyPage />],
        ['이용약관', () => <TermsPage />],
    ])('%s 화면에 자리표시자가 보이지 않음', (name, renderPage) => {
        const { container } = renderWithProviders(renderPage())
        expect(container.textContent, name).not.toContain(PLACEHOLDER)
    })

    it('개인정보처리방침에 호스팅 위탁 법인과 저장 위치가 나옴', () => {
        renderWithProviders(<PrivacyPage />)
        expect(screen.getByText('한국오라클 유한회사 (Oracle Korea Ltd.)')).toBeInTheDocument()
        expect(screen.getByText(/oracle\.com\/kr\/legal\/data-privacy-inquiry-form/)).toBeInTheDocument()
        expect(screen.getByText(/아시아·태평양 지역\(Cloudflare R2 위치 APAC\)에 저장/)).toBeInTheDocument()
    })
})
