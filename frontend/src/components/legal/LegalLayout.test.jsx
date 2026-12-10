import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import LegalLayout, { LegalSection } from './LegalLayout'

describe('LegalLayout', () => {
    it('하단 개인정보처리방침·이용약관 교차 링크는 눌림 높이 44px', () => {
        renderWithProviders(<LegalLayout title="이용약관" effectiveDate="2026년 12월 1일"><p>조항</p></LegalLayout>)

        for (const [name, href] of [['개인정보처리방침', '/privacy'], ['이용약관', '/terms']]) {
            const link = screen.getByRole('link', { name })
            expect(link).toHaveAttribute('href', href)
            expect(link).toHaveClass('inline-flex', 'min-h-11', 'items-center', 'px-1')
        }
    })

    it('조항 문단은 마지막 줄에 단어 하나만 남지 않도록 균형 줄바꿈', () => {
        renderWithProviders(<LegalSection title="1. 목적"><p>조항 본문</p></LegalSection>)

        expect(screen.getByText('조항 본문').parentElement).toHaveClass('text-pretty')
    })
})
