import { useCallback, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const MAX_SNAPSHOTS = 20
// 뒤로·앞으로 가기로 돌아오면 더 보기로 늘린 목록과 스크롤 위치를 그대로 잇도록 기록별 스냅숏 보관
const snapshots = new Map()

function remember(id, value) {
    snapshots.delete(id)
    snapshots.set(id, value)
    if (snapshots.size > MAX_SNAPSHOTS) snapshots.delete(snapshots.keys().next().value)
}

export function clearListSnapshots() {
    snapshots.clear()
}

// restored: 뒤로·앞으로 가기로 마운트될 때만 이 기록·주소의 마지막 목록, 아니면 undefined
// save: 지금 목록을 이 기록·주소의 스냅숏으로 저장
export function useListSnapshot(url) {
    const location = useLocation()
    const navigationType = useNavigationType()
    const id = `${location.key} ${url}`
    const [restored] = useState(() => (navigationType === 'POP' ? snapshots.get(id) : undefined))
    const save = useCallback((value) => remember(id, value), [id])
    return { restored, save }
}
