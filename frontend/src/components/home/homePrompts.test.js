import { describe, expect, it } from 'vitest'
import { COMMON_PROMPTS, selectHomePrompt, TIME_PROMPTS } from './homePrompts'

const at = (day, hour) => new Date(2026, 11, day, hour, 0, 0)

describe('홈 작성기 시간대·사용자별 문구 선택', () => {
    it('같은 날 같은 시간대에는 같은 사용자에게 항상 같은 문구를 반환', () => {
        const morningStart = selectHomePrompt(at(5, 5), 'alice')
        const morningEnd = selectHomePrompt(at(5, 10), 'alice')
        expect(morningStart).toBe(morningEnd)
    })

    it('00시대는 밤 구간을 쓰고 01~04시대는 새벽 구간을 사용', () => {
        const dawnSet = new Set(TIME_PROMPTS[0].texts.concat(COMMON_PROMPTS))
        const nightSet = new Set(TIME_PROMPTS[5].texts.concat(COMMON_PROMPTS))

        for (let day = 1; day <= 10; day += 1) {
            expect(nightSet.has(selectHomePrompt(at(day, 0), 'alice'))).toBe(true)
            expect(nightSet.has(selectHomePrompt(at(day, 22), 'alice'))).toBe(true)
            expect(dawnSet.has(selectHomePrompt(at(day, 1), 'alice'))).toBe(true)
            expect(dawnSet.has(selectHomePrompt(at(day, 4), 'alice'))).toBe(true)
        }
    })

    it('연속 5일 동안 시간대 문구 4개와 공통 문구 1개가 중복 없이 한 번씩 노출', () => {
        const morningTexts = TIME_PROMPTS[1].texts
        const fiveDays = [1, 2, 3, 4, 5].map((day) => selectHomePrompt(at(day, 8), 'alice'))

        expect(new Set(fiveDays).size).toBe(5)
        for (const text of morningTexts) {
            expect(fiveDays).toContain(text)
        }
        expect(fiveDays.filter((text) => COMMON_PROMPTS.includes(text))).toHaveLength(1)
    })

    it('20일 주기 동안 공통 문구 4개가 모두 한 번씩 순환', () => {
        const pickedCommons = []
        for (let day = 1; day <= 20; day += 1) {
            const prompt = selectHomePrompt(at(day, 15), 'alice')
            if (COMMON_PROMPTS.includes(prompt)) {
                pickedCommons.push(prompt)
            }
        }
        expect(pickedCommons).toHaveLength(COMMON_PROMPTS.length)
        expect(new Set(pickedCommons).size).toBe(COMMON_PROMPTS.length)
    })

    it('같은 날 모든 시간대를 돌아도 같은 공통 문구가 중복 노출되지 않음', () => {
        const hours = [2, 8, 12, 15, 19, 23]
        for (let day = 1; day <= 20; day += 1) {
            const prompts = hours.map((hour) => selectHomePrompt(at(day, hour), 'alice'))
            expect(new Set(prompts).size).toBe(hours.length)
        }
    })

    it('같은 시각이라도 사용자마다 다른 문구 오프셋을 적용', () => {
        const users = ['alice', 'bob', 'charlie', 'diana', 'evan']
        const prompts = users.map((name) => selectHomePrompt(at(5, 20), name))
        expect(new Set(prompts).size).toBeGreaterThan(1)
    })

    it('사용자명이 없어도 오류 없이 문구를 반환', () => {
        const prompt = selectHomePrompt(at(5, 12), undefined)
        expect(typeof prompt).toBe('string')
        expect(prompt.length).toBeGreaterThan(0)
    })

    it('모든 문구는 모바일 한 줄 노출에 맞는 길이 유지', () => {
        const allPrompts = TIME_PROMPTS.flatMap((slot) => slot.texts).concat(COMMON_PROMPTS)
        for (const text of allPrompts) {
            expect(text.length).toBeLessThanOrEqual(22)
        }
    })
})
