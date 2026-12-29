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

    it('개인정보처리방침에 파기 절차와 업체별 국외 이전 거부의 효과·방법이 나옴', () => {
        renderWithProviders(<PrivacyPage />)
        expect(screen.getByRole('heading', { name: '4. 파기 절차와 방법' })).toBeInTheDocument()
        expect(screen.getAllByText('위탁받는 자')).toHaveLength(3)
        expect(screen.getAllByText('거부의 효과')).toHaveLength(3)
        expect(screen.getByRole('heading', { name: '국외 이전을 거부하는 방법과 절차' })).toBeInTheDocument()
    })

    // 보관 기간은 application.properties의 app.admin.visit-retention-months 기본값과 같은 값
    it('개인정보처리방침에 닉네임 수집과 이용 날짜 6개월 보관이 나옴', () => {
        renderWithProviders(<PrivacyPage />)
        expect(screen.getByText(/닉네임\(다른 이용자에게 보이는 이름\)/)).toBeInTheDocument()
        expect(screen.getByText(/기록한 날부터 6개월 동안 보관한 뒤 지웁니다/)).toBeInTheDocument()
    })
})
