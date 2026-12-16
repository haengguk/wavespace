import { act, renderHook } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mockPageScroll } from '../../test/pageScroll'
import { clearScrollPositions, readScroll, scrollKeyOf } from '../../utils/scrollPositions'
import useRatingFilter from './useRatingFilter'

const renderFilter = (...initialEntries) => renderHook(() => {
    const [rating, setRating] = useRatingFilter()
    return { rating, setRating, location: useLocation(), navigate: useNavigate() }
}, { wrapper: ({ children }) => <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter> })

describe('useRatingFilter', () => {
    it.each([
        ['?tab=reviews&rating=4.5', 4.5],
        ['?tab=reviews&rating=5', 5],
        ['?rating=0.5&tab=reviews', 0.5],
    ])('%s는 그 별점', (search, rating) => {
        expect(renderFilter(`/songs/1${search}`).result.current.rating).toBe(rating)
    })

    it.each([
        '?tab=reviews',
        '?tab=reviews&rating=',
        '?tab=reviews&rating=abc',
        '?tab=reviews&rating=0',
        '?tab=reviews&rating=6',
        '?tab=reviews&rating=4.3',
        '?tab=reviews&rating=-4',
        '?tab=reviews&rating=4&rating=3',
        '?tab=reviews&rate=4',
        '?rating=4.5',
        '?tab=home&rating=4.5',
    ])('%s는 필터 없음', (search) => {
        expect(renderFilter(`/songs/1${search}`).result.current.rating).toBeNull()
    })

    it('바꾸거나 풀어도 기록을 늘리지 않고 state와 다른 쿼리를 유지', () => {
        const { result } = renderFilter('/songs/1')
        act(() => result.current.navigate('/songs/1?tab=reviews&rating=4', { state: { fromDetail: 'home-key' } }))

        act(() => result.current.setRating(3.5))
        expect(result.current.rating).toBe(3.5)
        expect(result.current.location).toMatchObject({ search: '?tab=reviews&rating=3.5', state: { fromDetail: 'home-key' } })

        act(() => result.current.setRating(null))
        expect(result.current.rating).toBeNull()
        expect(result.current.location).toMatchObject({ search: '?tab=reviews', state: { fromDetail: 'home-key' } })

        act(() => result.current.navigate(-1))
        expect(result.current.location.search).toBe('')
    })

    it('주소로 바로 들어와 바꾸면 돌아갈 기록이 없다는 표시를 남김', () => {
        const { result } = renderFilter('/songs/1?tab=reviews&rating=4')
        act(() => result.current.setRating(3))
        act(() => result.current.setRating(null))
        expect(result.current.location.state).toEqual({ direct: true })
    })

    describe('스크롤', () => {
        let scroll
        beforeEach(() => {
            clearScrollPositions()
            scroll = mockPageScroll({ bodyTop: 500 })
        })
        afterEach(() => scroll.restore())

        it('바뀐 기록에도 보던 위치를 남김', () => {
            const { result } = renderFilter('/songs/1?tab=reviews&rating=4')
            act(() => window.scrollTo(0, 700))
            act(() => result.current.setRating(null))
            expect(readScroll(scrollKeyOf(result.current.location))).toBe(700)
        })
    })
})
