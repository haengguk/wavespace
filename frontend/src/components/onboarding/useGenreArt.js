import { useEffect, useState } from 'react'
import { fetchGenreCovers } from './genreMood'
import { firstColoredCover } from './stageTone'

// 장르 코드 → { covers, lead }. lead는 스테이지 색을 낼 커버 주소(모두 무채색이면 null, 아직 계산 중이면 undefined).
// 누르는 순간 색이 바뀌도록 고르기 전에 미리 계산
export default function useGenreArt(codes) {
    const [art, setArt] = useState({})
    const key = codes.join(',')

    useEffect(() => {
        if (!key) return undefined
        let active = true
        key.split(',').forEach(async (code) => {
            const covers = await fetchGenreCovers(code)
            if (!active) return
            setArt((prev) => (prev[code] ? prev : { ...prev, [code]: { covers } }))
            const found = await firstColoredCover(covers)
            if (active) setArt((prev) => ({ ...prev, [code]: { covers, lead: found?.url ?? null } }))
        })
        return () => { active = false }
    }, [key])

    return art
}
