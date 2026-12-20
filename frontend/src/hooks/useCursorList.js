import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { mergeFresh, useListSnapshot } from './useListSnapshot'

const isCanceled = (error, signal) => signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'

// 처음부터 count개를 채울 때까지 이어 받음
async function fetchAtLeast(url, size, count, signal) {
    const items = []
    let cursor
    do {
        const response = await api.get(url, { params: { cursor, size }, signal, background: true })
        items.push(...response.data.items)
        cursor = response.data.nextCursor ?? undefined
    } while (cursor !== undefined && items.length < count && !signal.aborted)
    return items
}

// { items, nextCursor } 형식의 커서 목록. url이 바뀌면 호출부에서 key로 다시 마운트해 처음부터 시작.
// state는 loading | ready | error, 추가 페이지의 실패는 moreError로 따로 알림.
// 뒤로 가기로 돌아오면 보관한 목록을 바로 보이고, 같은 범위를 뒤에서 다시 받아 값만 새로 맞춤.
// restore=false는 열 때마다 새로 받아야 하는 팝오버용. 뒤로 가기 뒤에도 낡은 스냅숏을 쓰지 않음.
// refreshKey가 바뀌면 지금 목록을 둔 채 첫 페이지를 다시 받아 교체. 방금 쓴 글을 새로고침 없이 반영
export function useCursorList(url, size = 20, { restore = true, refreshKey = 0 } = {}) {
    const snapshot = useListSnapshot(url)
    const restored = restore ? snapshot.restored : undefined
    const { save } = snapshot
    const [items, setItems] = useState(restored?.items ?? [])
    const [cursor, setCursor] = useState(restored?.cursor ?? null)
    const [state, setState] = useState(restored ? 'ready' : 'loading')
    const [loadingMore, setLoadingMore] = useState(false)
    const [moreError, setMoreError] = useState(false)
    const [retryKey, setRetryKey] = useState(0)
    const loadingMoreRef = useRef(false)
    const moreAbortRef = useRef(null)
    const freshenRef = useRef(null)

    useEffect(() => {
        const controller = new AbortController()
        // 스냅숏으로 시작했으면 다시 시도 전까지 첫 페이지로 덮어쓰지 않음
        if (restored && retryKey === 0 && refreshKey === 0) {
            freshenRef.current = controller
            fetchAtLeast(url, size, restored.items.length, controller.signal)
                .then((fresh) => {
                    if (!controller.signal.aborted) setItems((prev) => mergeFresh(prev, fresh))
                })
                // 실패해도 보관한 목록을 그대로 씀
                .catch((error) => {
                    if (!isCanceled(error, controller.signal)) logError(`Failed to freshen ${url}`, error)
                })
            return () => controller.abort()
        }
        api.get(url, { params: { size }, signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setItems(response.data.items)
                setCursor(response.data.nextCursor ?? null)
                setState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError(`Failed to fetch ${url}`, error)
                setState('error')
            })
        return () => controller.abort()
    }, [url, size, retryKey, refreshKey, restored])

    useEffect(() => () => {
        moreAbortRef.current?.abort()
        loadingMoreRef.current = false
    }, [])

    useEffect(() => {
        if (state === 'ready') save({ items, cursor })
    }, [save, state, items, cursor])

    const loadMore = useCallback(async () => {
        if (cursor == null || loadingMoreRef.current) return
        loadingMoreRef.current = true
        setLoadingMore(true)
        setMoreError(false)
        moreAbortRef.current?.abort()
        const controller = new AbortController()
        moreAbortRef.current = controller
        try {
            const response = await api.get(url, { params: { cursor, size }, signal: controller.signal })
            if (controller.signal.aborted) return
            setItems((prev) => [...prev, ...response.data.items])
            setCursor(response.data.nextCursor ?? null)
        } catch (error) {
            if (isCanceled(error, controller.signal)) return
            logError(`Failed to fetch ${url}`, error)
            setMoreError(true)
        } finally {
            loadingMoreRef.current = false
            if (!controller.signal.aborted) setLoadingMore(false)
        }
    }, [url, size, cursor])

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    // 불러온 항목만 고칠 때 사용. 그 전에 보낸 새로 맞추기 응답이 고친 값을 덮지 않도록 중단
    const mutate = (update) => {
        freshenRef.current?.abort()
        setItems(update)
    }

    return { items, state, hasMore: cursor != null, loadingMore, moreError, loadMore, retry, mutate }
}
