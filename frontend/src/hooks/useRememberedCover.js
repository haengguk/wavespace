import { useEffect, useState } from 'react'

export const NO_COVER = 'none'

const read = (key) => {
    try {
        return sessionStorage.getItem(key)
    } catch {
        return null
    }
}

// 화면을 다시 열 때마다 연회색에서 시작해 번쩍이지 않도록 지난번 머리 커버를 기억.
// 커버가 정해지기(settled) 전에는 지난번 값이나 null, 정해졌는데 커버가 없으면 NO_COVER
export default function useRememberedCover(key, settled, cover) {
    const [last] = useState(() => read(key))
    const value = settled ? cover || NO_COVER : last

    useEffect(() => {
        if (!settled) return
        try {
            sessionStorage.setItem(key, value)
        } catch {
            // 저장하지 못하면 다음에도 연회색에서 시작
        }
    }, [key, settled, value])

    return value
}
