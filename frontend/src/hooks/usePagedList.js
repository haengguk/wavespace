import { useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { itemKey, mergeFresh, useListSnapshot } from './useListSnapshot'

const EMPTY = { items: [], page: 0, last: true, loading: true, error: false }
const isCanceled = (error, signal) => signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'

// firstPage부터 lastPage까지 차례로 받아 합침. 마지막 페이지를 만나면 그 자리에서 멈춤
async function fetchPages(url, size, firstPage, lastPage, signal, background = false) {
    const items = []
    let page = firstPage - 1
    let last = false
    do {
        page += 1
        const response = await api.get(url, { params: { page, size }, signal, background })
        items.push(...response.data.content)
        last = response.data.last
    } while (!last && page < lastPage && !signal.aborted)
    return { items, page, last }
}

// 공개 목록을 페이지 단위로 불러와 이어 붙임. url이 바뀌면 진행 중 요청을 취소하고 처음부터 다시 시작.
// url이 없으면 선행 데이터(대상 ID 등)를 기다리는 중이라 요청 없이 loading 유지.
// 뒤로 가기로 돌아오면 보관한 목록을 바로 보이고, 같은 범위를 뒤에서 다시 받아 값만 새로 맞춤. keyOf는 번호(id)가 없는 항목용
export function usePagedList(url, pageSize = 10, keyOf = itemKey) {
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
    const freshenRef = useRef(null)
    // 토스트의 되돌리기처럼 나중에 불리는 함수도 그 사이 바뀐 주소·읽은 페이지 기준으로 동작하도록 최신 값 보관
    const latestRef = useRef({ url, page: state.page })
    useEffect(() => {
        latestRef.current = { url, page: state.page }
    })

    // firstPage가 0이면 교체, 아니면 이어 붙임
    const load = (targetUrl, firstPage, lastPage = firstPage) => {
        if (firstPage === 0) freshenRef.current?.abort()
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const requestId = ++requestIdRef.current
        loadingRef.current = true
        return fetchPages(targetUrl, pageSize, firstPage, lastPage, controller.signal)
            .then((result) => {
                if (requestId !== requestIdRef.current || controller.signal.aborted) return
                loadingRef.current = false
                setState((prev) => ({
                    items: firstPage === 0 ? result.items : [...prev.items, ...result.items],
                    page: result.page,
                    last: result.last,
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
        if (restoredUrlRef.current === url) {
            const controller = new AbortController()
            freshenRef.current = controller
            fetchPages(url, pageSize, 0, restored.page, controller.signal, true)
                .then((fresh) => {
                    if (controller.signal.aborted) return
                    setState((prev) => ({ ...prev, items: mergeFresh(prev.items, fresh.items, keyOf, fresh.last) }))
                })
                // 실패해도 보관한 목록을 그대로 씀
                .catch((error) => {
                    if (!isCanceled(error, controller.signal)) logError('목록을 새로 맞추지 못했습니다.', error)
                })
            return () => controller.abort()
        }
        restoredUrlRef.current = null
        load(url, 0)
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

    const start = (firstPage, lastPage = firstPage) => {
        const currentUrl = latestRef.current.url
        if (!currentUrl) return
        if (firstPage > 0 && loadingRef.current) return
        setState((prev) => ({ ...prev, loading: true, error: false }))
        load(currentUrl, firstPage, lastPage)
    }

    // 삭제처럼 서버 재조회 없이 불러온 항목만 고칠 때 사용. 그 전에 보낸 새로 맞추기 응답이 고친 값을 덮지 않도록 중단
    const mutate = (update) => {
        freshenRef.current?.abort()
        setState((prev) => ({ ...prev, items: update(prev.items) }))
    }

    return {
        ...state,
        reload: () => start(0),
        loadMore: () => start(latestRef.current.page + 1),
        // 앞쪽에 항목이 생기거나 빠져 페이지 경계가 밀린 뒤 사용. 더 보기로 늘린 범위는 유지
        refresh: () => start(0, latestRef.current.page),
        mutate,
    }
}
