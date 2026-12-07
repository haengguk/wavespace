import { screen } from '@testing-library/react'
import { Link, useParams } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { setReducedMotion } from './browserMocks'
import { renderWithProviders } from './render'

function Probe() {
    const { user, status } = useAuth()
    const toast = useToast()
    const { id } = useParams()
    return (
        <div>
            <p>{status}:{user?.nickname ?? '손님'}</p>
            <p>대상 {id ?? '없음'}</p>
            <button type="button" onClick={() => toast('저장했습니다')}>저장</button>
            <Link to="/reviews?sort=latest">리뷰로</Link>
        </div>
    )
}

describe('renderWithProviders', () => {
    it('비로그인 기본값과 경로 인자', () => {
        renderWithProviders(<Probe />, { route: '/songs/42', path: '/songs/:id' })

        expect(screen.getByText('anonymous:손님')).toBeInTheDocument()
        expect(screen.getByText('대상 42')).toBeInTheDocument()
    })

    it('로그인 회원 주입, 토스트 표시, 이동 뒤 주소 확인', async () => {
        const { events, getLocation } = renderWithProviders(<Probe />, { user: { id: 1, nickname: '파도' } })

        expect(screen.getByText('authenticated:파도')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '저장' }))
        expect(screen.getByRole('status')).toHaveTextContent('저장했습니다')

        await events.click(screen.getByRole('link', { name: '리뷰로' }))
        expect(getLocation()).toMatchObject({ pathname: '/reviews', search: '?sort=latest' })
    })

    it('동작 줄이기 설정 전환과 change 이벤트', () => {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)')
        const seen = []
        query.addEventListener('change', (event) => seen.push(event.matches))

        expect(query.matches).toBe(false)
        setReducedMotion(true)
        expect(query.matches).toBe(true)
        expect(seen).toEqual([true])
    })

    it('jsdom에 없는 대화상자 API 보완', () => {
        const dialog = document.createElement('dialog')
        document.body.append(dialog)

        dialog.showModal()
        expect(dialog).toHaveAttribute('open')
        dialog.close()
        expect(dialog).not.toHaveAttribute('open')
        dialog.remove()
    })
})
