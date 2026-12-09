import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

const WAIT_MS = 3000

// 화면 이동 뒤 포커스를 새 화면의 h1로 옮겨 스크린리더가 이동을 알아채게 한다.
// 데이터를 받은 뒤에야 h1이 그려지는 화면이 있어, 나타날 때까지 잠시 기다린다. 온보딩은 자체적으로 포커스를 관리한다.
export default function RouteFocus() {
    const { pathname } = useLocation()
    // 개발 모드의 효과 이중 실행에도 첫 화면을 이동으로 보지 않도록 경로로 비교한다.
    const lastPathname = useRef(pathname)

    useEffect(() => {
        if (lastPathname.current === pathname) return undefined
        lastPathname.current = pathname
        if (pathname.startsWith('/welcome')) return undefined

        const main = document.getElementById('main')
        if (!main) return undefined

        const focusHeading = () => {
            const headings = Array.from(main.querySelectorAll('h1'))
            const heading = headings.find((el) => el.offsetParent !== null || el.getClientRects().length > 0) || headings[0]
            if (!heading) return false
            heading.setAttribute('tabindex', '-1')
            heading.focus({ preventScroll: true })
            return true
        }

        if (focusHeading()) return undefined
        const observer = new MutationObserver(() => {
            if (focusHeading()) observer.disconnect()
        })
        observer.observe(main, { childList: true, subtree: true })
        const timer = setTimeout(() => observer.disconnect(), WAIT_MS)
        return () => {
            observer.disconnect()
            clearTimeout(timer)
        }
    }, [pathname])

    return null
}
