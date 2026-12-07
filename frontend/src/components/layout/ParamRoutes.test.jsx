import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import { KOPIS_ID_PATTERN } from '../../utils/concert'
import { NumericRoute, PatternRoute } from './ParamRoutes'

function renderAt(path) {
    render(
        <MemoryRouter initialEntries={[path]}>
            <Suspense fallback={null}>
                <Routes>
                    <Route path="/songs/:id" element={<NumericRoute param="id"><h1>곡 화면</h1></NumericRoute>} />
                    <Route path="/concerts/:kopisId" element={<PatternRoute param="kopisId" pattern={KOPIS_ID_PATTERN}><h1>공연 화면</h1></PatternRoute>} />
                </Routes>
            </Suspense>
        </MemoryRouter>,
    )
}

describe('주소 조각 검사 라우트', () => {
    // 404 화면은 지연 로딩이라 첫 변환이 대기 시간을 넘기지 않도록 미리 불러 둠
    beforeAll(async () => {
        await import('../../pages/NotFoundPage')
    })

    it('숫자 주소는 화면을 엶', () => {
        renderAt('/songs/1234')
        expect(screen.getByRole('heading', { name: '곡 화면' })).toBeInTheDocument()
    })

    it.each(['/songs/abc', '/songs/12a', '/songs/-1'])('%s는 404', async (path) => {
        renderAt(path)
        expect(await screen.findByRole('heading', { name: '페이지를 찾을 수 없습니다' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '곡 화면' })).not.toBeInTheDocument()
    })

    it('공연 ID는 형식이 맞을 때만 열림', () => {
        renderAt('/concerts/PF123456')
        expect(screen.getByRole('heading', { name: '공연 화면' })).toBeInTheDocument()
    })

    it('형식이 틀린 공연 ID는 404', async () => {
        renderAt('/concerts/123456')
        expect(await screen.findByRole('heading', { name: '페이지를 찾을 수 없습니다' })).toBeInTheDocument()
    })
})
