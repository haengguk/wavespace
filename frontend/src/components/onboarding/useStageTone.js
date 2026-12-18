import { useEffect, useState } from 'react'
import { FALLBACK_LIGHT } from '../../utils/coverTone'
import { firstColoredCover, mostVividCover } from './stageTone'

// 색을 아직 모를 때. 다른 화면의 커버 머리처럼 연회색에서 시작해 색이 오면 전환
const DEFAULT_LEAD = { url: null, tone: FALLBACK_LIGHT }

// 스테이지 색과 그 색을 낸 커버. covers는 앞이 우선인 후보 주소, fallbacks는 고른 것이 없을 때(empty) 쓸 인기 곡 커버.
// ready가 아니면(아직 받는 중) 그대로 두고, 후보가 모두 무채색이면 이전 색을, 이전 색도 없으면 인기 곡 색 사용
export default function useStageTone({ covers, fallbacks, ready, empty }) {
    const [lead, setLead] = useState(DEFAULT_LEAD)
    const key = covers.join('\n')
    const fallbackKey = fallbacks.join('\n')
    const uncolored = lead.url === null

    useEffect(() => {
        if (!ready) return undefined
        let active = true
        const resolve = async () => {
            const found = await firstColoredCover(key ? key.split('\n') : [])
            if (found || !(empty || uncolored)) return found
            return (await mostVividCover(fallbackKey ? fallbackKey.split('\n') : [])) ?? DEFAULT_LEAD
        }
        resolve().then((next) => { if (active && next) setLead(next) })
        return () => { active = false }
    }, [key, fallbackKey, ready, empty, uncolored])

    return lead
}
