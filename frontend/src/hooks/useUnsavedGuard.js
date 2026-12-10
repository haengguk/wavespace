import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const pushGuard = () => window.history.pushState({ ...window.history.state, wavespaceGuard: true }, '')

// BrowserRouter에는 useBlocker가 없어 세 경로를 직접 막음: 탭 닫기·새로고침(beforeunload), 앱 안 링크 클릭, 뒤로 가기.
// 뒤로 가기는 변경이 처음 생길 때 같은 주소의 기록 한 칸(경비 항목)을 쌓아 두고, 그 칸이 빠지는 순간 확인을 띄움.
// pending 이 있으면 확인 대화상자를 보여 주고, confirmLeave 로 나가거나 stay 로 남음.
// 저장 후 이동처럼 확인 없이 나갈 때는 leave(to)로 경비 항목을 먼저 걷어 낸 뒤 현재 기록을 대체.
export default function useUnsavedGuard(dirty) {
    const navigate = useNavigate()
    const [pending, setPending] = useState(null)
    const dirtyRef = useRef(dirty)
    const armedRef = useRef(false)
    // 경비 항목을 걷어 내려고 한 칸 뒤로 가는 중. 도착하면 afterDropRef 실행
    const droppingRef = useRef(false)
    const afterDropRef = useRef(null)

    useEffect(() => {
        dirtyRef.current = dirty
    }, [dirty])

    useEffect(() => {
        if (!dirty) {
            // 저장하거나 편집을 되돌리면 경비 항목 자체를 걷어 냄. 표식만 지우면 같은 주소 기록이 남아
            // 다른 화면으로 갔다 돌아온 뒤 뒤로 가기 한 번이 같은 화면에 머묾
            if (armedRef.current && window.history.state?.wavespaceGuard) {
                armedRef.current = false
                droppingRef.current = true
                window.history.go(-1)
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

        // 걷어 내는 중이면 도착한 뒤 다시 쌓음
        if (!armedRef.current && !droppingRef.current) {
            pushGuard()
            armedRef.current = true
        }
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload)
            document.removeEventListener('click', onClick, true)
        }
    }, [dirty])

    useEffect(() => {
        const onPopState = () => {
            if (droppingRef.current) {
                droppingRef.current = false
                const after = afterDropRef.current
                afterDropRef.current = null
                if (after) {
                    after()
                } else if (dirtyRef.current) {
                    pushGuard()
                    armedRef.current = true
                }
                return
            }
            if (!armedRef.current) return
            if (dirtyRef.current) {
                pushGuard()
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
        const replaceTo = () => navigate(to, { replace: true })
        if (droppingRef.current) {
            afterDropRef.current = replaceTo
            return
        }
        if (!armedRef.current) {
            replaceTo()
            return
        }
        armedRef.current = false
        droppingRef.current = true
        afterDropRef.current = replaceTo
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
