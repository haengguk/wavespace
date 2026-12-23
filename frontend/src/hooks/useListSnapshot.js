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

// 목록을 보관한 뒤 상세 화면 등에서 바뀐 글·리뷰의 값(좋아요·댓글 수, 지웠으면 removed). 되살릴 때 덧씌워 서버 응답 전에도 새 값으로 보임
const changes = new Map()
const MAX_CHANGES = 200
// 글과 리뷰는 번호가 겹칠 수 있어 작성 시각까지 같아야 같은 항목
const changeKey = (item) => `${item.id} ${item.createdAt}`

export function clearListSnapshots() {
    snapshots.clear()
    changes.clear()
}

export function rememberChange(item, change) {
    const key = changeKey(item)
    const merged = { ...changes.get(key), ...change }
    changes.delete(key)
    changes.set(key, merged)
    if (changes.size > MAX_CHANGES) changes.delete(changes.keys().next().value)
}

const withChange = (item) => {
    // 묶음의 review는 그중 최근 하나일 뿐이라, 그것만 지웠다고 묶음째 빼지 않음
    if (item.ratingGroup) return item
    const change = item.review ? changes.get(changeKey(item.review)) : changes.get(changeKey(item))
    if (!change) return item
    return item.review ? { ...item, review: { ...item.review, ...change } } : { ...item, ...change }
}

// 타임라인 묶음은 새로 평가할 때마다 activityId가 바뀌므로 사람과 날짜로 구별
export const itemKey = (item) => (item.ratingGroup ? `${item.actor.id} ${item.ratingGroup.date}` : item.activityId ?? item.id)

// 되살린 목록에 새로 받은 값 반영. 보던 자리가 밀리지 않도록 순서는 그대로 두고 새 항목은 끼우지 않음.
// 새로 받은 범위 안인데 없어진 항목은 지워진 것이라 빼고, 그 뒤쪽은 앞에 글이 늘어 밀려났을 수 있어 남김.
// complete(끝까지 받음)면 밀려난 것이 있을 수 없어 없어진 항목을 모두 뺌
export function mergeFresh(items, fresh, keyOf = itemKey, complete = false) {
    const byKey = new Map(fresh.map((item) => [keyOf(item), item]))
    const lastFound = items.findLastIndex((item) => byKey.has(keyOf(item)))
    return items
        .filter((item, index) => byKey.has(keyOf(item)) || (!complete && index > lastFound))
        .map((item) => byKey.get(keyOf(item)) ?? item)
}

// restored: 뒤로·앞으로 가기로 마운트될 때만 이 기록·주소의 마지막 목록, 아니면 undefined
// save: 지금 목록을 이 기록·주소의 스냅숏으로 저장
export function useListSnapshot(url) {
    const location = useLocation()
    const navigationType = useNavigationType()
    const id = `${location.key} ${url}`
    const [restored] = useState(() => {
        const snapshot = navigationType === 'POP' ? snapshots.get(id) : undefined
        return snapshot && { ...snapshot, items: snapshot.items.map(withChange).filter((item) => !(item.review ?? item).removed) }
    })
    const save = useCallback((value) => remember(id, value), [id])
    return { restored, save }
}
