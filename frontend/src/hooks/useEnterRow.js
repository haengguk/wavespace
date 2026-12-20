import { useCallback, useLayoutEffect, useRef } from 'react'
import { openRow } from '../utils/listMotion'

const rowIn = (list, id) => list?.querySelector(`[data-row="${id}"]`)

// 방금 더한 한 줄만 자리가 열리며 나타나게 함. 목록을 처음 그리거나 더 보기로 늘어난 줄에는 쓰지 않음.
// listRef는 목록, data-row는 줄에 붙이는 번호. enter(id)는 그 줄을 더하기 직전에 부름. 서버에서 다시 받아 나중에 나타나도 그때 한 번만 움직임
export default function useEnterRow() {
    const listRef = useRef(null)
    const seenListRef = useRef(null)
    const idRef = useRef(null)

    useLayoutEffect(() => {
        const list = listRef.current
        const opened = list !== seenListRef.current
        seenListRef.current = list
        const row = idRef.current === null ? null : rowIn(list, idRef.current)
        if (!row) return
        idRef.current = null
        // 탭을 열어 목록 전체가 새로 나타난 경우는 제외. 줄이 하나뿐이면 방금 쓴 첫 글
        if (!opened || list.children.length === 1) openRow(row)
    })

    // 이미 보이는 줄을 고친 경우는 제외
    const enter = useCallback((id) => {
        if (id != null && !rowIn(listRef.current, id)) idRef.current = id
    }, [])
    return { listRef, enter }
}
