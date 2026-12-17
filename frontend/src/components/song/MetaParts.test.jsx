import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MetaParts from './MetaParts'

describe('MetaParts', () => {
    afterEach(() => vi.restoreAllMocks())

    it('같은 글자가 두 번 와도 둘 다 보이고 key 경고가 없음', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const { container } = render(<MetaParts parts={['2014', null, '2014', '힙합/랩']} />)

        expect(container).toHaveTextContent(/^2014 · 2014 · 힙합\/랩$/)
        expect(error).not.toHaveBeenCalled()
    })
})
