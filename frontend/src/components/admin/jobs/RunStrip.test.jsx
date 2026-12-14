import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { runStripSummary } from '../jobLabels'
import RunStrip, { RUN_SLOTS } from './RunStrip'

const runs = (...statuses) => statuses.map((status) => ({ status, durationSeconds: 60 }))

describe('RunStrip', () => {
    it('빈 자리를 왼쪽에 두고 최신 실행을 오른쪽 끝에 놓는다', () => {
        render(<RunStrip runs={runs('SUCCEEDED', 'FAILED', 'SKIPPED')} />)

        const strip = screen.getByRole('img', { name: '최근 3회 실행: 성공 1번, 실패 1번, 건너뜀 1번' })
        const cells = [...strip.children]
        expect(cells).toHaveLength(RUN_SLOTS)
        expect(cells.slice(0, RUN_SLOTS - 3).every((cell) => cell.className.includes('bg-[var(--mb-viz-track)]'))).toBe(true)
        // 성공은 물러난 회색, 실패만 위험 빨강
        expect(cells.at(-3).style.background).toBe('var(--mb-viz-quiet)')
        expect(cells.at(-2).style.background).toBe('var(--mb-danger)')
        // 건너뜀은 반 높이
        expect(cells.at(-1).className).toContain('h-1/2')
    })

    it('20회를 넘으면 오래된 실행부터 잘라 낸다', () => {
        render(<RunStrip runs={[...runs('FAILED'), ...Array.from({ length: RUN_SLOTS }, () => ({ status: 'SUCCEEDED' }))]} />)

        expect(screen.getByRole('img', { name: `최근 ${RUN_SLOTS}회 실행: 성공 ${RUN_SLOTS}번` })).toBeInTheDocument()
    })

    it('기록이 없으면 그렇다고 읽힌다', () => {
        expect(runStripSummary([])).toBe('끝난 실행 기록 없음')
    })
})
