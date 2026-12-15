import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import BrandLogo from './BrandLogo'

const wordmarkOf = (container) => container.querySelector('img')
const candidates = (img) => img.getAttribute('srcset').split(',').map((part) => part.trim().split(' ')[1])

describe('BrandLogo 워드마크 이미지', () => {
    it('원본 전체 PNG 대신 워드마크만 자른 WebP를 표시 크기에 맞춰 고르게 함', () => {
        const { container } = render(<BrandLogo height={28} alt="" />)
        const img = wordmarkOf(container)

        expect(img.getAttribute('src')).toMatch(/wavespace-wordmark-72.*\.webp$/)
        expect(img.getAttribute('srcset')).not.toMatch(/\.png/)
        expect(candidates(img)).toEqual(['160w', '320w'])
        // 480단위 폭을 높이 108 기준에서 28로 줄인 값
        expect(img.getAttribute('sizes')).toBe(`${(480 * 28) / 108}px`)
        expect(img.style.width).toBe(`${(480 * 28) / 108}px`)
    })

    it('메뉴바 크기(24·28px)는 2배까지만, 로그인 카드(36px)는 3배까지 후보로 둠', () => {
        const { container } = render(
            <>
                <BrandLogo height={24} alt="" />
                <BrandLogo height={36} alt="" />
            </>,
        )
        const [navbar, card] = container.querySelectorAll('img')

        expect(candidates(navbar)).toEqual(['160w', '320w'])
        expect(candidates(card)).toEqual(['160w', '320w', '480w'])
    })

    it('바깥 폭은 그대로 두어 이미지가 늦게 와도 자리가 밀리지 않음', () => {
        const { container } = render(<BrandLogo height={36} alt="Wavespace" />)
        const logo = container.firstElementChild

        expect(logo).toHaveAttribute('role', 'img')
        expect(logo).toHaveAttribute('aria-label', 'Wavespace')
        expect(logo.style.width).toBe('215px')
        expect(logo.style.height).toBe('36px')
        expect(wordmarkOf(container)).toHaveAttribute('width', '160')
        expect(wordmarkOf(container)).toHaveAttribute('height', '36')
    })
})
