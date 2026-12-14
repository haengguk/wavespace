import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import JobRunStats from './JobRunStats'

const counts = (patch = {}) => ({ succeeded: 0, partial: 0, failed: 0, skipped: 0, ...patch })

describe('JobRunStats', () => {
    it('걸린 시간은 건너뜀을 빼고 마지막 값과 중앙값을 보인다', () => {
        const runs = [
            { status: 'SUCCEEDED', durationSeconds: 120 },
            { status: 'SKIPPED', durationSeconds: 0 },
            { status: 'FAILED', durationSeconds: 30 },
            { status: 'SUCCEEDED', durationSeconds: 600 },
        ]
        render(<JobRunStats runs={runs} counts={counts({ succeeded: 2, failed: 1, skipped: 1 })} />)

        expect(screen.getByText('10분')).toBeInTheDocument()
        expect(screen.getByText(/중앙값 2분/)).toBeInTheDocument()
        expect(screen.getByRole('img', { name: '최근 3회 걸린 시간. 가장 짧게 30초, 가장 길게 10분, 마지막 10분' })).toBeInTheDocument()
    })

    it('성공률은 부분 성공을 성공으로, 건너뜀은 분모에서 빼고 10번 전에는 n/N만 보인다', () => {
        render(<JobRunStats runs={[]} counts={counts({ succeeded: 2, partial: 1, failed: 1, skipped: 3 })} />)

        expect(screen.getByRole('meter', { name: '30일 성공률' })).toHaveAttribute('aria-valuetext', '3/4')
        expect(screen.getByText('부분 성공 1번 포함 · 건너뜀 3번 제외')).toBeInTheDocument()
        expect(screen.getByText('끝난 실행 기록이 없습니다')).toBeInTheDocument()
    })

    it('10번 이상에서 95%에 못 미치면 목표 아래로 표시한다', () => {
        render(<JobRunStats runs={[]} counts={counts({ succeeded: 18, failed: 2 })} />)

        expect(screen.getByRole('meter', { name: '30일 성공률' })).toHaveAttribute('aria-valuetext', '90%, 목표 아래')
    })

    it('끝난 실행이 없으면 미터 대신 글로 알린다', () => {
        render(<JobRunStats runs={[]} counts={counts({ skipped: 2 })} />)

        expect(screen.queryByRole('meter')).not.toBeInTheDocument()
        expect(screen.getByText('건너뛴 실행만 2번입니다')).toBeInTheDocument()
    })
})
