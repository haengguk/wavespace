import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import CoverCard from './CoverCard'
import SubjectSubline from './SubjectSubline'
import TrackRow from './TrackRow'

// 테스트 설정(css: false)이 CSS 가져오기를 비우므로 원문을 직접 읽음
const INDEX_CSS = readFileSync(resolve(cwd(), 'src/index.css'), 'utf8')

const artist = { name: 'Imagine Dragons', to: '/artists/Imagine%20Dragons?id=9' }

describe('작은 글자 링크의 눌림 영역', () => {
    it('제목 아래 아티스트 링크는 넓힌 영역을 가지고, 말줄임 줄은 그 영역을 자르지 않게 아래를 늘림', () => {
        const cases = [
            <SubjectSubline subject={{ kind: 'SONG', artist }} className="truncate" />,
            <TrackRow title="Believer" to="/songs/1" artist={artist.name} artistTo={artist.to} />,
        ]
        for (const ui of cases) {
            const { unmount } = renderWithProviders(ui)
            const link = screen.getByRole('link', { name: artist.name })
            expect(link).toHaveClass('mb-hit-under')
            expect(link.closest('.truncate')).toHaveClass('mb-hit-line')
            unmount()
        }
    })

    it('두 줄까지 보이는 카드의 아티스트는 자르는 줄이 아니라 그 바깥 상자를 기준으로 넓힘', () => {
        renderWithProviders(<CoverCard to="/songs/1" title="Believer" artist={artist.name} artistTo={artist.to} />)
        const link = screen.getByRole('link', { name: artist.name })

        // 링크에 relative가 붙으면 기준이 링크로 바뀌어 line-clamp가 넓힌 영역을 다시 자름
        expect(link.className).toContain('before:absolute')
        expect(link.className).not.toMatch(/relative|mb-hit/)
        expect(link.closest('.line-clamp-2').parentElement).toHaveClass('relative')
    })

    it('말줄임 상자의 안쪽 여백과 음수 바깥 여백이 같은 크기라 배치가 움직이지 않음', () => {
        const rule = (name) => INDEX_CSS.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))[1]

        expect(rule('mb-hit-box')).toMatch(/margin: -10px -4px; padding: 10px 4px;/)
        expect(rule('mb-hit-line')).toMatch(/margin-bottom: -11px; padding-bottom: 11px;/)
    })
})
