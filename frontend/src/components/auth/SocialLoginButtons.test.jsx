import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSocialProviders from '../../hooks/useSocialProviders'
import SocialLoginButtons from './SocialLoginButtons'

vi.mock('../../hooks/useSocialProviders', () => ({ default: vi.fn() }))

const COUNT_KEY = 'wavespace_social_provider_count'
const placeholders = (container) => container.querySelectorAll('.react-loading-skeleton')

describe('SocialLoginButtons', () => {
    beforeEach(() => {
        useSocialProviders.mockReset()
    })

    it('목록을 받는 동안 지원하는 제공자 수만큼 단추 자리를 먼저 잡아 입력칸이 밀리지 않음', () => {
        useSocialProviders.mockReturnValue(null)
        const { container } = render(<SocialLoginButtons redirect="/" />)

        expect(placeholders(container)).toHaveLength(3)
        expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
        expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    it('지난 방문에서 본 제공자 수만큼만 자리를 잡고, 없었다면 자리도 두지 않음', () => {
        localStorage.setItem(COUNT_KEY, '1')
        useSocialProviders.mockReturnValue(null)
        const { container, unmount } = render(<SocialLoginButtons redirect="/" />)
        expect(placeholders(container)).toHaveLength(1)
        unmount()

        localStorage.setItem(COUNT_KEY, '0')
        const second = render(<SocialLoginButtons redirect="/" />)
        expect(second.container).toBeEmptyDOMElement()
    })

    it('받은 제공자 단추를 그리고 다음 방문을 위해 개수를 기억', () => {
        useSocialProviders.mockReturnValue(['google', 'kakao'])
        const { container } = render(<SocialLoginButtons redirect="/" />)

        expect(screen.getByRole('link', { name: '구글 로그인' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '카카오 로그인' })).toBeInTheDocument()
        expect(placeholders(container)).toHaveLength(0)
        expect(localStorage.getItem(COUNT_KEY)).toBe('2')
    })

    it('안내 한 줄은 목록을 받는 동안에도 같은 자리를 차지해 단추가 밀리지 않음', () => {
        const note = '처음이어도 소셜 계정으로 바로 가입할 수 있습니다.'
        useSocialProviders.mockReturnValue(null)
        const { rerender } = render(<SocialLoginButtons redirect="/" note={note} />)
        expect(screen.getByText(note)).toHaveClass('text-sm')

        useSocialProviders.mockReturnValue(['google'])
        rerender(<SocialLoginButtons redirect="/" note={note} />)
        expect(screen.getByText(note).nextElementSibling).toContainElement(screen.getByRole('link', { name: '구글 로그인' }))
    })

    it('켜진 제공자가 없으면 안내까지 아무것도 그리지 않음', () => {
        useSocialProviders.mockReturnValue([])
        const { container } = render(<SocialLoginButtons redirect="/" note="처음이어도 가입할 수 있습니다." />)

        expect(container).toBeEmptyDOMElement()
        expect(localStorage.getItem(COUNT_KEY)).toBe('0')
    })
})
