import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

// BrowserRouter에는 useBlocker가 없어 세 경로를 직접 막음: 탭 닫기·새로고침(beforeunload), 앱 안 링크 클릭, 뒤로 가기.
// 뒤로 가기는 변경이 처음 생길 때 같은 주소의 기록 한 칸(경비 항목)을 쌓아 두고, 그 칸이 빠지는 순간 확인을 띄움.
// pending 이 있으면 확인 대화상자를 보여 주고, confirmLeave 로 나가거나 stay 로 남음.
// 저장 후 이동처럼 확인 없이 나갈 때는 leave(to)로 경비 항목을 먼저 걷어 낸 뒤 현재 기록을 대체.
export default function useUnsavedGuard(dirty) {
    const navigate = useNavigate()
    const [pending, setPending] = useState(null)
    const dirtyRef = useRef(dirty)
    const armedRef = useRef(false)

    useEffect(() => {
        dirtyRef.current = dirty
    }, [dirty])

    useEffect(() => {
        if (!dirty) {
            // 편집을 원래대로 되돌렸을 때 남아 있던 history 경비 표식을 비움
            if (armedRef.current && window.history.state?.wavespaceGuard) {
                const nextState = { ...window.history.state }
                delete nextState.wavespaceGuard
                window.history.replaceState(nextState, '')
            }
            return undefined
        }
        const onBeforeUnload = (event) => {
            event.preventDefault()
            event.returnValue = ''
        }
        const onClick = (event) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
            if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
            const url = new URL(anchor.href, window.location.href)
            if (url.origin !== window.location.origin) return
            if (url.pathname === window.location.pathname && url.search === window.location.search) return
            event.preventDefault()
            event.stopPropagation()
            setPending({ kind: 'link', to: `${url.pathname}${url.search}${url.hash}` })
        }
        window.addEventListener('beforeunload', onBeforeUnload)
        document.addEventListener('click', onClick, true)

        if (!armedRef.current) {
            window.history.pushState({ ...window.history.state, wavespaceGuard: true }, '')
            armedRef.current = true
        }
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload)
            document.removeEventListener('click', onClick, true)
        }
    }, [dirty])

    useEffect(() => {
        const onPopState = () => {
            if (!armedRef.current) return
            if (dirtyRef.current) {
                window.history.pushState({ ...window.history.state, wavespaceGuard: true }, '')
                setPending({ kind: 'back' })
            } else {
                armedRef.current = false
                window.history.go(-1)
            }
        }
        window.addEventListener('popstate', onPopState)
        return () => window.removeEventListener('popstate', onPopState)
    }, [])

    const leave = useCallback((to) => {
        if (!armedRef.current) {
            navigate(to, { replace: true })
            return
        }
        armedRef.current = false
        window.addEventListener('popstate', () => navigate(to, { replace: true }), { once: true })
        window.history.go(-1)
    }, [navigate])

    const confirmLeave = () => {
        const target = pending
        setPending(null)
        if (!target) return
        if (target.kind === 'link') {
            leave(target.to)
            return
        }
        // 뒤로 가기: 되쌓은 경비 항목과 편집 화면 기록 두 칸을 건너뜀
        armedRef.current = false
        window.history.go(-2)
    }

    const stay = () => setPending(null)

    return { pending, confirmLeave, stay, leave }
}
