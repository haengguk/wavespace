import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { useListSnapshot } from './useListSnapshot'

const isCanceled = (error, signal) => signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'

// { items, nextCursor } 형식의 커서 목록. url이 바뀌면 호출부에서 key로 다시 마운트해 처음부터 시작.
// state는 loading | ready | error, 추가 페이지의 실패는 moreError로 따로 알림.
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

    useEffect(() => {
        // 스냅숏으로 시작했으면 다시 시도 전까지 첫 페이지로 덮어쓰지 않음
        if (restored && retryKey === 0 && refreshKey === 0) return undefined
        const controller = new AbortController()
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

    return { items, state, hasMore: cursor != null, loadingMore, moreError, loadMore, retry }
}
