import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import DigSummary from './DigSummary'

const card = (id) => ({ song: { itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: null }, previewUrl: null })
const save = (id) => ({ card: card(id), action: 'SAVE' })
const rate = (id, rating) => ({ card: card(id), action: 'RATE', rating })

describe('DigSummary', () => {
    it.each([
        ['담은 곡만', [save(1)], '담은 곡을 앞으로의 디깅에 반영합니다.'],
        ['높게 평가한 곡만', [rate(1, 4)], '높게 평가한 곡을 앞으로의 디깅에 반영합니다.'],
        ['담은 곡과 높게 평가한 곡', [save(1), rate(2, 4.5)], '담은 곡과 높게 평가한 곡을 앞으로의 디깅에 반영합니다.'],
        ['담은 곡과 낮게 평가한 곡', [save(1), rate(2, 2)], '담은 곡을 앞으로의 디깅에 반영합니다.'],
        ['낮게 평가한 곡만', [rate(1, 3.5)], '좋아하는 곡에 별점을 남길수록 디깅이 내 취향에 가까워집니다.'],
    ])('%s이면 다음 추천에 쓰이는 것만 알림', (_, judgments, line) => {
        renderWithProviders(<DigSummary total={12} judgments={judgments} reflectsSaves onAgain={() => {}} />)
        expect(screen.getByText(line)).toBeInTheDocument()
    })

    it('고른 아티스트가 기준인 판은 반영한다고 하지 않음', () => {
        renderWithProviders(<DigSummary total={12} judgments={[save(1), rate(2, 5)]} onAgain={() => {}} />)
        expect(screen.queryByText(/디깅/)).toBeNull()
    })
})
