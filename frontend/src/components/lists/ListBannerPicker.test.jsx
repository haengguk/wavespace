import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ListBannerPicker, { MAX_BANNER_BYTES } from './ListBannerPicker'

describe('ListBannerPicker', () => {
    let createUrlSpy
    let revokeUrlSpy

    beforeEach(() => {
        createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-banner')
        revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    })

    afterEach(() => {
        createUrlSpy.mockRestore()
        revokeUrlSpy.mockRestore()
    })

    it('JPG·PNG가 아니거나 5MB를 넘으면 오류를 표시하고 onChange를 부르지 않음', () => {
        const onChange = vi.fn()
        const { container } = render(<ListBannerPicker value={null} onChange={onChange} />)
        const input = container.querySelector('input[type="file"]')

        const gif = new File(['gif'], 'anim.gif', { type: 'image/gif' })
        fireEvent.change(input, { target: { files: [gif] } })
        expect(screen.getByText('JPG 또는 PNG 이미지만 올릴 수 있습니다.')).toBeInTheDocument()
        expect(onChange).not.toHaveBeenCalled()

        const big = new File([new Uint8Array(MAX_BANNER_BYTES + 1)], 'huge.jpg', { type: 'image/jpeg' })
        fireEvent.change(input, { target: { files: [big] } })
        expect(screen.getByText('5MB 이하 이미지만 올릴 수 있습니다.')).toBeInTheDocument()
        expect(onChange).not.toHaveBeenCalled()
    })

    it('원격 R2 배너를 지울 때는 revokeObjectURL을 부르지 않고 로컬 blob URL만 해제', async () => {
        const user = userEvent.setup()
        const onChange = vi.fn()
        const { rerender } = render(
            <ListBannerPicker
                value={{ file: null, url: 'https://media.example.test/banners/1/a.jpg', path: 'banners/1/a.jpg' }}
                onChange={onChange}
            />,
        )

        await user.click(screen.getByRole('button', { name: '삭제' }))
        expect(onChange).toHaveBeenCalledWith(null)
        expect(revokeUrlSpy).not.toHaveBeenCalled()

        rerender(<ListBannerPicker value={{ file: new File(['x'], 'b.jpg', { type: 'image/jpeg' }), url: 'blob:mock-banner', path: null }} onChange={onChange} />)
        await user.click(screen.getByRole('button', { name: '삭제' }))
        expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-banner')
    })
})
