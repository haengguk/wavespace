import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BELOW_XL } from '../../hooks/useMediaQuery'
import { setMediaMatches } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import HeadActionRow from './HeadActionRow'

const renderRow = (props) => renderWithProviders(
    <HeadActionRow tools={<button type="button">나중에 듣기</button>} onMore={vi.fn()} {...props}>
        <button type="button">평가하기</button>
        <button type="button">미리듣기</button>
    </HeadActionRow>,
)
const order = () => [...document.querySelectorAll('button, a')].map((item) => item.getAttribute('aria-label') || item.textContent)
const DIG = { label: '이 곡에서 디깅', artistId: 55 }

describe('HeadActionRow 디깅 자리', () => {
    afterEach(() => setMediaMatches(BELOW_XL, false))

    it('좁은 화면은 동작 더 보기 바로 왼쪽의 둥근 단추이고 원 아래에 짧은 이름', () => {
        setMediaMatches(BELOW_XL, true)
        renderRow({ dig: DIG })

        expect(order()).toEqual(['평가하기', '미리듣기', '나중에 듣기', '이 곡에서 디깅', '동작 더 보기'])
        const dig = screen.getByRole('link', { name: '이 곡에서 디깅' })
        expect(dig).toHaveAttribute('href', '/dig?seed=artist:55')
        expect(dig).toHaveTextContent(/^디깅$/)
    })

    it('넓은 화면은 이름이 보이는 알약으로 미리듣기 다음', () => {
        renderRow({ dig: DIG })

        expect(order()).toEqual(['평가하기', '미리듣기', '이 곡에서 디깅', '나중에 듣기', '동작 더 보기'])
        expect(screen.getByRole('link', { name: '이 곡에서 디깅' })).toHaveTextContent('이 곡에서 디깅')
    })

    it('아티스트를 아직 모르면 자리를 지킨 채 누를 수 없고, 넘기지 않으면 그리지 않음', () => {
        const { unmount } = renderRow({ dig: { label: '이 곡에서 디깅', artistId: null } })
        expect(screen.getByRole('button', { name: '이 곡에서 디깅' })).toBeDisabled()
        unmount()

        renderRow({ dig: null })
        expect(order()).not.toContain('이 곡에서 디깅')
    })
})
