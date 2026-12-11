import { useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'

// 프로필 탭. 주소 쿼리(?tab=)와 맞춰 뒤로가기·공유에도 선택한 탭 유지, 첫 탭은 쿼리 없이
export default function useProfileTab(items) {
    const location = useLocation()
    const [searchParams, setSearchParams] = useSearchParams()
    const tabsRef = useRef(null)
    const first = items[0].key
    const requested = searchParams.get('tab') ?? location.state?.tab
    const tab = items.some((item) => item.key === requested) ? requested : first

    const changeTab = (next) => setSearchParams(next === first ? {} : { tab: next }, { replace: true })

    // 머리의 숫자를 눌렀을 때. 탭을 바꾸고 탭 줄이 화면 위에 오도록
    const openTab = (next) => {
        changeTab(next)
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        tabsRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    }

    return { tab, changeTab, openTab, tabsRef }
}
