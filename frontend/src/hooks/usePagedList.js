import { useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { useListSnapshot } from './useListSnapshot'

const EMPTY = { items: [], page: 0, last: true, loading: true, error: false }
const isCanceled = (error, signal) => signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'

// 공개 목록을 페이지 단위로 불러와 이어 붙임. url이 바뀌면 진행 중 요청을 취소하고 처음부터 다시 시작.
// url이 없으면 선행 데이터(대상 ID 등)를 기다리는 중이라 요청 없이 loading 유지
export function usePagedList(url, pageSize = 10) {
    const { restored, save } = useListSnapshot(url)
    const [prevUrl, setPrevUrl] = useState(url)
    const [state, setState] = useState(() => (restored ? { ...restored, loading: false, error: false } : EMPTY))
    if (url !== prevUrl) {
        setPrevUrl(url)
        setState(EMPTY)
    }
    // 스냅숏으로 시작한 주소는 첫 페이지로 덮어쓰지 않음. 다른 주소로 바뀌면 그때부터는 처음부터 불러옴
    const restoredUrlRef = useRef(restored ? url : null)
    const requestIdRef = useRef(0)
    const loadingRef = useRef(false)
    const abortRef = useRef(null)

    const load = (page) => {
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const requestId = ++requestIdRef.current
        loadingRef.current = true
        return api.get(url, { params: { page, size: pageSize }, signal: controller.signal })
            .then((response) => {
                if (requestId !== requestIdRef.current || controller.signal.aborted) return
                loadingRef.current = false
                setState((prev) => ({
                    items: page === 0 ? response.data.content : [...prev.items, ...response.data.content],
                    page,
                    last: response.data.last,
                    loading: false,
                    error: false,
                }))
            })
            .catch((error) => {
                if (requestId !== requestIdRef.current || isCanceled(error, controller.signal)) return
                loadingRef.current = false
                logError('목록을 불러오지 못했습니다.', error)
                setState((prev) => ({ ...prev, loading: false, error: true }))
            })
    }

    useEffect(() => {
        if (!url) return undefined
        if (restoredUrlRef.current === url) return undefined
        restoredUrlRef.current = null
        load(0)
        return () => {
            requestIdRef.current += 1
            loadingRef.current = false
            abortRef.current?.abort()
        }
    }, [url]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (state.loading || state.error) return
        save({ items: state.items, page: state.page, last: state.last })
    }, [save, state])

    const start = (page) => {
        if (!url) return
        if (page > 0 && loadingRef.current) return
        setState((prev) => ({ ...prev, loading: true, error: false }))
        load(page)
    }

    // 삭제처럼 서버 재조회 없이 불러온 항목만 고칠 때 사용
    const mutate = (update) => setState((prev) => ({ ...prev, items: update(prev.items) }))

    return { ...state, reload: () => start(0), loadMore: () => start(state.page + 1), mutate }
}
