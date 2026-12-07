import { describe, expect, it, vi } from 'vitest'
import { addRecentSearch, readRecentSearches, removeRecentSearch } from './recentSearches'

const KEY = 'wavespace.recentSearches'

describe('recentSearches', () => {
    it('새 검색어는 앞에, 최대 5개', () => {
        ;['a', 'b', 'c', 'd', 'e', 'f'].forEach(addRecentSearch)

        expect(readRecentSearches()).toEqual(['f', 'e', 'd', 'c', 'b'])
    })

    it('같은 검색어는 앞으로 옮기고 앞뒤 공백 제거, 빈 검색어는 무시', () => {
        addRecentSearch('아이유')
        addRecentSearch('뉴진스')
        addRecentSearch('  아이유 ')
        addRecentSearch('   ')

        expect(readRecentSearches()).toEqual(['아이유', '뉴진스'])
    })

    it('삭제', () => {
        addRecentSearch('a')
        addRecentSearch('b')

        expect(removeRecentSearch('a')).toEqual(['b'])
        expect(readRecentSearches()).toEqual(['b'])
    })

    it('저장 값이 깨졌거나 문자열이 아니면 걸러 냄', () => {
        localStorage.setItem(KEY, '{not json')
        expect(readRecentSearches()).toEqual([])

        localStorage.setItem(KEY, JSON.stringify({ a: 1 }))
        expect(readRecentSearches()).toEqual([])

        localStorage.setItem(KEY, JSON.stringify(['a', 1, null, 'b']))
        expect(readRecentSearches()).toEqual(['a', 'b'])
    })

    it('저장소를 쓸 수 없어도 결과 목록은 돌려줌', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('QuotaExceededError')
        })

        expect(addRecentSearch('a')).toEqual(['a'])
    })
})
