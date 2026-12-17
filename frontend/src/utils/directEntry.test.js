import { describe, expect, it } from 'vitest'
import { isDirectEntry, replacedState } from './directEntry'

describe('바로 들어온 화면 판단', () => {
    it.each([
        ['첫 기록', { key: 'default', state: null }, true],
        ['기록을 바꾼 첫 화면', { key: 'a1', state: { direct: true } }, true],
        ['앱 안에서 들어온 화면', { key: 'a1', state: null }, false],
        ['값을 들고 앱 안에서 들어온 화면', { key: 'a1', state: { backLabel: '게시글' } }, false],
    ])('%s', (_, location, direct) => {
        expect(isDirectEntry(location)).toBe(direct)
    })

    it('바로 들어온 기록을 여러 번 바꿔도 그 사실과 있던 값을 이음', () => {
        const first = replacedState({ key: 'default', state: { backLabel: '게시글' } })
        expect(first).toEqual({ backLabel: '게시글', direct: true })
        expect(replacedState({ key: 'a1', state: first })).toEqual(first)
    })

    it('앱 안에서 들어왔으면 있던 값만 그대로 넘김', () => {
        const state = { fromDetail: 'home-key', backLabel: '게시글' }
        expect(replacedState({ key: 'a1', state })).toBe(state)
        expect(replacedState({ key: 'a1', state: null })).toBeNull()
    })
})
